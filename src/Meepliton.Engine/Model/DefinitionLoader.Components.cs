using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Loading of component sets: piece types with their products, fixed properties and changeable state, and the behaviour a
/// type or one of its items carries (abilities, rules and modifiers; format reference, 15.2).
/// </summary>
internal sealed partial class DefinitionLoader
{
    /// <summary>Name given to the property that says which item a piece was made from.</summary>
    public const string ItemProperty = "item";

    private readonly HashSet<string> _pieceRuleIds = [];

    private List<ComponentSetDef> LoadComponentSets(JsonElement root, int maxPlayers)
    {
        var sets = new List<ComponentSetDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "components"))
        {
            WarnUnknown(el, path, "id", "zone", "product", "props", "count", "scope", "state", "abilities", "rules", "modifiers", "items");
            var id = Id(el, path, seen, forExpressions: false);
            var zone = ReqString(el, "zone", path);
            var (count, countExpr) = LoadCount(el, path, 1, "(0 declares a piece type that only create() makes)");

            var product = LoadProduct(el, path);
            var props = LoadFixedProps(el, path, product);
            var perPlayer = Choice(el, "scope", path, Scopes, "shared") == "player";
            var (state, stateDecls) = LoadStateDefaults(el, path, product, props);
            if (perPlayer)
                foreach (var key in product.Select(x => x.Item1).Concat(props.Select(x => x.Item1)).Concat(state.Select(x => x.Item1)))
                    if (key == "owner") _bag.Error(path, "Per-player pieces already have a read-only 'owner'; do not define it yourself.");

            var owner = id ?? "piece";
            var abilities = LoadAbilities(el, path);
            var rules = LoadPieceRules(el, path, owner);
            var modifiers = LoadModifiers(el, path);
            var kind = PieceKind.Merge(null, abilities, rules, modifiers);
            var items = LoadItems(el, path, owner, kind, product, props, state);
            if (id is not null && zone is not null)
                sets.Add(new ComponentSetDef(id, zone, product, props, count, perPlayer, state, abilities, rules, modifiers, items) { Kind = kind, CountExpr = countExpr, StateDecls = stateDecls });
        }

        long total = 0;
        foreach (var s in sets)
        {
            long perCopy = 1;
            foreach (var (_, values) in s.Product) perCopy = Math.Min(perCopy * Math.Max(values.Count, 1), _limits.MaxComponents + 1L);
            var copies = s.ItemList.Count == 0 ? s.Count : s.ItemList.Sum(i => (long)(i.Count ?? s.Count));
            if (s.CountExpr is not null || s.ItemList.Any(i => i.CountExpr is not null)) copies = 1; // checked per player count by the binder
            total += Math.Min(perCopy * copies * (s.PerPlayer ? maxPlayers : 1), _limits.MaxComponents + 1L);
        }
        if (total > _limits.MaxComponents)
            _bag.Error("components", $"The game has more than {_limits.MaxComponents} component instances.");
        return sets;
    }

    /// <summary>A <c>count</c>: a whole number, or an expression over <c>playerCount</c> worked out when a table is created.</summary>
    private (int Count, CompiledExpr? Expr) LoadCount(JsonElement el, string path, int fallback, string zeroNote)
    {
        if (!el.TryGetProperty("count", out var c) || c.ValueKind == JsonValueKind.Null) return (fallback, null);
        if (c.ValueKind != JsonValueKind.Number) return (fallback, LoadExpr(c, Join(path, "count")));
        var count = Int(el, "count", path, fallback) ?? fallback;
        if (count < 0) _bag.Error(Join(path, "count"), $"'count' cannot be negative {zeroNote}".TrimEnd() + ".");
        return (count, null);
    }

    private List<(string, IReadOnlyList<object?>)> LoadProduct(JsonElement el, string path)
    {
        var product = new List<(string, IReadOnlyList<object?>)>();
        if (!el.TryGetProperty("product", out var p) || p.ValueKind == JsonValueKind.Null) return product;
        if (p.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "product"), "'product' must be an object of lists.");
            return product;
        }
        foreach (var prop in p.EnumerateObject())
        {
            var values = new List<object?>();
            if (prop.Value.ValueKind != JsonValueKind.Array || prop.Value.GetArrayLength() == 0)
                _bag.Error(Join(path, "product." + prop.Name), "Each product entry must be a non-empty list.");
            else
                foreach (var v in prop.Value.EnumerateArray())
                    values.Add(Scalar(v, Join(path, "product." + prop.Name), allowBool: false));
            product.Add((prop.Name, values));
        }
        return product;
    }

    private List<(string, object?)> LoadFixedProps(JsonElement el, string path, List<(string, IReadOnlyList<object?>)> product)
    {
        var props = new List<(string, object?)>();
        if (!el.TryGetProperty("props", out var pr) || pr.ValueKind == JsonValueKind.Null) return props;
        if (pr.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "props"), "'props' must be an object.");
            return props;
        }
        foreach (var prop in pr.EnumerateObject())
        {
            if (product.Any(x => x.Item1 == prop.Name))
                _bag.Error(Join(path, "props." + prop.Name), $"'{prop.Name}' is also a product key.");
            props.Add((prop.Name, PropValue(prop.Value, Join(path, "props." + prop.Name))));
        }
        return props;
    }

    private (List<(string, object?)> State, List<PropertyDecl> Decls) LoadStateDefaults(
        JsonElement el, string path, List<(string, IReadOnlyList<object?>)> product, List<(string, object?)> props)
    {
        var decls = LoadStateDecls(el, path, name =>
            product.Any(x => x.Item1 == name) || props.Any(x => x.Item1 == name)
                ? $"'{name}' is also a fixed property; a value is either fixed or changeable." : null);
        return ([.. decls.Select(d => (d.Name, d.Initial))], decls);
    }

    /// <summary>
    /// A <c>state</c> object: each changeable value is written as a bare starting value (any type, the old way) or as a
    /// declaration holding <c>type</c> (format reference, 21.1). <paramref name="clash"/> gives the error for a name that is not free.
    /// </summary>
    private List<PropertyDecl> LoadStateDecls(JsonElement el, string path, Func<string, string?> clash, string key = "state")
    {
        var decls = new List<PropertyDecl>();
        if (!el.TryGetProperty(key, out var st) || st.ValueKind == JsonValueKind.Null) return decls;
        if (st.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, key), $"'{key}' must be an object of starting values.");
            return decls;
        }
        foreach (var prop in st.EnumerateObject())
        {
            var spath = Join(path, key + "." + prop.Name);
            if (!IsIdentifier(prop.Name)) _bag.Error(spath, BadName(prop.Name, "state name"));
            if (clash(prop.Name) is { } problem) _bag.Error(spath, problem);
            if (IsDeclaration(prop.Value))
            {
                WarnUnknown(prop.Value, spath, [.. DeclKeys, "initial"]);
                decls.Add(LoadDecl(prop.Value, spath, prop.Name) ?? PropertyDecl.Plain(prop.Name, null));
                continue;
            }
            decls.Add(PropertyDecl.Plain(prop.Name, prop.Value.ValueKind == JsonValueKind.Null ? null : Scalar(prop.Value, spath, allowBool: true)));
        }
        return decls;
    }

    /// <summary>A fixed property: a scalar, or a flat list of scalars (such as the symbols on a card).</summary>
    private object? PropValue(JsonElement v, string path)
    {
        if (v.ValueKind != JsonValueKind.Array) return Scalar(v, path, allowBool: true);
        var list = new List<object?>();
        foreach (var item in v.EnumerateArray()) list.Add(Scalar(item, path, allowBool: true));
        return list;
    }

    // ---- items ----

    private List<ItemDef> LoadItems(
        JsonElement set, string path, string owner, PieceKind? setKind,
        List<(string, IReadOnlyList<object?>)> product, List<(string, object?)> setProps, List<(string, object?)> state)
    {
        var items = new List<ItemDef>();
        var seen = new HashSet<string>();
        foreach (var (el, ipath) in Items(set, path, "items"))
        {
            WarnUnknown(el, ipath, "id", "count", "props", "abilities", "rules", "modifiers");
            var id = Id(el, ipath, seen, forExpressions: false);
            var hasCount = el.TryGetProperty("count", out var c) && c.ValueKind != JsonValueKind.Null;
            var (itemCount, itemCountExpr) = hasCount ? LoadCount(el, ipath, 1, "") : (1, null);
            var props = new List<(string, object?)>();
            if (el.TryGetProperty("props", out var pr) && pr.ValueKind != JsonValueKind.Null)
            {
                if (pr.ValueKind != JsonValueKind.Object) _bag.Error(Join(ipath, "props"), "'props' must be an object.");
                else
                    foreach (var prop in pr.EnumerateObject())
                    {
                        var ppath = Join(ipath, "props." + prop.Name);
                        if (product.Any(x => x.Item1 == prop.Name) || state.Any(x => x.Item1 == prop.Name))
                            _bag.Error(ppath, $"'{prop.Name}' is a product key or changeable value of the type; an item can only set fixed properties.");
                        props.Add((prop.Name, PropValue(prop.Value, ppath)));
                    }
            }
            var named = id ?? "item";
            var abilities = LoadAbilities(el, ipath);
            var rules = LoadPieceRules(el, ipath, owner + "." + named);
            var modifiers = LoadModifiers(el, ipath);
            if (id is not null)
                items.Add(new ItemDef(id, hasCount ? itemCount : null, props, abilities, rules, modifiers)
                    { Kind = PieceKind.Merge(setKind, abilities, rules, modifiers), CountExpr = itemCountExpr });
        }
        if (items.Count > 0)
        {
            var taken = product.Select(x => x.Item1).Concat(setProps.Select(x => x.Item1)).Concat(state.Select(x => x.Item1))
                .Concat(items.SelectMany(i => i.Props.Select(x => x.Key)));
            if (taken.Contains(ItemProperty))
                _bag.Error(Join(path, "items"), $"'{ItemProperty}' is set for you on pieces made from items (it holds the item's id); do not define it yourself.");
        }
        return items;
    }

    // ---- abilities, piece rules and modifiers ----

    private List<AbilityDef> LoadAbilities(JsonElement el, string path)
    {
        var abilities = new List<AbilityDef>();
        if (!el.TryGetProperty("abilities", out var a) || a.ValueKind == JsonValueKind.Null) return abilities;
        if (a.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "abilities"), "'abilities' must be an object: each name is a script or an expression.");
            return abilities;
        }
        foreach (var prop in a.EnumerateObject())
        {
            var apath = Join(path, "abilities." + prop.Name);
            if (!IdentifierPattern().IsMatch(prop.Name))
            {
                _bag.Error(apath, $"'{prop.Name}' is not a valid ability name: use letters, digits and underscores, starting with a letter.");
                continue;
            }
            if (LoadAbility(prop.Name, prop.Value, apath) is { } ability) abilities.Add(ability);
        }
        return abilities;
    }

    /// <summary>
    /// One ability. An array is a script (parsed tree), an object, number or true/false is an expression; text is a script
    /// when it parses as one (empty text is an empty script) and an expression otherwise.
    /// </summary>
    private AbilityDef? LoadAbility(string name, JsonElement value, string path)
    {
        if (value.ValueKind == JsonValueKind.Array)
            return LoadScript(value, path) is { } script ? new AbilityDef(name, script, null) : null;
        if (value.ValueKind != JsonValueKind.String)
            return LoadExpr(value, path) is { } expr ? new AbilityDef(name, null, expr) : null;

        var text = value.GetString()!;
        var asScript = TextParser.ParseScript(text);
        if (asScript.Value is { } statements) return new AbilityDef(name, new CompiledScript(statements, new Slot(path, text)), null);
        var asExpr = TextParser.ParseExpr(text);
        if (asExpr.Value is { } node) return new AbilityDef(name, null, new CompiledExpr(node, new Slot(path, text)));

        // Neither: report the error of the form the text looks like it was meant to be.
        var error = text.Contains(';') || text.Contains('}') ? asScript.Error! : asExpr.Error!;
        _bag.Error(path, error.Message, error.Line, error.Column);
        return null;
    }

    private List<RuleDef> LoadPieceRules(JsonElement el, string path, string owner)
    {
        var rules = new List<RuleDef>();
        if (!el.TryGetProperty("rules", out var arr) || arr.ValueKind == JsonValueKind.Null) return rules;
        if (arr.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(Join(path, "rules"), "'rules' must be an array.");
            return rules;
        }
        var i = 0;
        foreach (var rule in arr.EnumerateArray())
        {
            var rpath = $"{path}.rules[{i}]";
            var fallback = $"{owner}.rule{++i}";
            if (rule.ValueKind != JsonValueKind.Object) { _bag.Error(rpath, "Each rule must be an object."); continue; }
            var id = OptString(rule, "id", rpath, fallback);
            if (id != fallback && !IdentifierPattern().IsMatch(id))
            {
                _bag.Error(Join(rpath, "id"), BadName(id, "rule name"));
                continue;
            }
            if (!_pieceRuleIds.Add(id)) _bag.Error(Join(rpath, "id"), $"Duplicate rule id '{id}'.");
            if (LoadRule(rule, rpath, id) is { } loaded) rules.Add(loaded);
        }
        return rules;
    }

    private List<ModifierDef> LoadModifiers(JsonElement el, string path)
    {
        var modifiers = new List<ModifierDef>();
        if (!el.TryGetProperty("modifiers", out var m) || m.ValueKind == JsonValueKind.Null) return modifiers;
        if (m.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "modifiers"), "'modifiers' must be an object: each name is a lambda such as v => v - 1.");
            return modifiers;
        }
        foreach (var prop in m.EnumerateObject())
        {
            var mpath = Join(path, "modifiers." + prop.Name);
            if (!IdentifierPattern().IsMatch(prop.Name))
            {
                _bag.Error(mpath, $"'{prop.Name}' is not a valid modifier name: use letters, digits and underscores, starting with a letter.");
                continue;
            }
            // A modifier is a lambda, or { "apply": lambda, "owner": true } to apply only to the holder's own subject.
            var owner = false;
            var value = prop.Value;
            if (value.ValueKind == JsonValueKind.Object && value.TryGetProperty("apply", out var apply) && !value.TryGetProperty("op", out _))
            {
                WarnUnknown(value, mpath, "apply", "owner");
                owner = value.TryGetProperty("owner", out var o) && o.ValueKind == JsonValueKind.True;
                if (value.TryGetProperty("owner", out var ow) && ow.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    _bag.Error(Join(mpath, "owner"), "'owner' must be true or false.");
                value = apply;
                mpath = Join(mpath, "apply");
            }
            if (LoadExpr(value, mpath, allowLambda: true) is not { } lambda) continue;
            if (lambda.Node is LambdaExpr) modifiers.Add(new ModifierDef(prop.Name, lambda, owner));
            else _bag.Error(mpath, "A modifier is a lambda written like v => v - 1.");
        }
        return modifiers;
    }
}
