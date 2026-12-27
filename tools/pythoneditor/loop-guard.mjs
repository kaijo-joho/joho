// 短い制限は準備完了後の実行時間。入力を待っている間は進めない。
export const loopPolicy = detected => detected
  ? { ms: 2000, lines: 10, chars: 240 }
  : { ms: 5000, lines: 30, chars: 720 };

// 単純な整数の初期化と while だけを調べる。式の評価やコードの書き換えはしない。
// 分岐・関数・入力・途中の break などがある場合は通常の時間制限に任せる。
export const LOOP_CHECK = String.raw`
def _editor_loop_line(source):
    import ast, operator, warnings

    def integer(node):
        if isinstance(node, ast.Constant) and type(node.value) is int:
            return node.value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            if isinstance(node.operand, ast.Constant) and type(node.operand.value) is int:
                return -node.operand.value if isinstance(node.op, ast.USub) else node.operand.value

    def name(node):
        return node.id if isinstance(node, ast.Name) else None

    def increment(stmt, var):
        if isinstance(stmt, ast.AugAssign):
            op, amount = stmt.op, integer(stmt.value)
        else:
            value = stmt.value
            if name(value) == var:
                return 0
            if not isinstance(value, ast.BinOp) or name(value.left) != var:
                return None
            op, amount = value.op, integer(value.right)
        if amount is not None and isinstance(op, (ast.Add, ast.Sub)):
            return amount if isinstance(op, ast.Add) else -amount

    try:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            body = ast.parse(source).body
    except (SyntaxError, RecursionError, ValueError, OverflowError):
        return 0

    values = {}
    for stmt in body:
        if isinstance(stmt, ast.While):
            loop = stmt
            break
        if not isinstance(stmt, ast.Assign) or len(stmt.targets) != 1:
            return 0
        key, value = name(stmt.targets[0]), integer(stmt.value)
        if not key or key == 'print' or value is None:
            return 0
        values[key] = value
    else:
        return 0

    test = loop.test
    always = isinstance(test, ast.Constant) and (test.value is True or integer(test) == 1)
    if not always:
        if not isinstance(test, ast.Compare) or len(test.ops) != 1:
            return 0
        var, op = name(test.left), type(test.ops[0])
        start, bound = values.get(var), integer(test.comparators[0])
        compare = {ast.Lt: operator.lt, ast.LtE: operator.le, ast.Gt: operator.gt,
                   ast.GtE: operator.ge, ast.Eq: operator.eq, ast.NotEq: operator.ne}.get(op)
        if start is None or bound is None or compare is None or not compare(start, bound):
            return 0

    delta = 0
    for stmt in loop.body:
        if isinstance(stmt, ast.Pass):
            continue
        if isinstance(stmt, ast.Continue):
            break
        if isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call):
            call = stmt.value
            if (name(call.func) == 'print'
                    and all(isinstance(a, ast.Constant) or name(a) in values for a in call.args)
                    and all(k.arg in ('end', 'sep') and isinstance(k.value, ast.Constant)
                            and isinstance(k.value.value, str) for k in call.keywords)):
                continue
        key = name(stmt.target) if isinstance(stmt, ast.AugAssign) else (
            name(stmt.targets[0]) if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 else None)
        if key not in values:
            return 0
        change = increment(stmt, key)
        if change is None:
            return 0
        if not always and key == var:
            delta += change

    if always or delta == 0:
        return loop.lineno
    if (op in (ast.Lt, ast.LtE) and delta < 0) or (op in (ast.Gt, ast.GtE) and delta > 0):
        return loop.lineno
    if op is ast.NotEq and ((bound - start) * delta < 0 or (bound - start) % delta):
        return loop.lineno
    return 0

_editor_loop_line(_editor_code)
`;

// 実行中は画面に必要な先頭部分だけを送る。有限のループは終了時に残りも送る。
// 改行のない print(end=...) にも別途文字数の上限を設ける。
export function previewLength(value, budget) {
  if (!budget.lines || !budget.chars) return 0;
  let end = Math.min(value.length, budget.chars);
  for (let i = 0; i < end; i++) {
    if (value[i] === '\n' && --budget.lines === 0) { end = i + 1; break; }
  }
  if (end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) {
    end--;
    budget.chars = end;
  }
  budget.chars -= end;
  return end;
}
