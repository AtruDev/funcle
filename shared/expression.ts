import { create, parseDependencies, type MathNode } from 'mathjs';

// Só o parser: o resto do mathjs não entra no bundle do navegador.
const { parse } = create({ parseDependencies: parseDependencies! });

/** Função real de uma variável. Devolve NaN fora do domínio. */
export type RealFn = (x: number) => number;

export type ExpressionErrorCode =
  | 'empty' // campo vazio
  | 'tooLong' // texto ou árvore grande demais
  | 'syntax' // o parser não entendeu (parêntese faltando, operador solto…)
  | 'unknownSymbol' // variável ou nome que não existe (y, t, sinx…)
  | 'unknownFunction' // função fora da lista branca
  | 'forbidden'; // qualquer outra construção recusada (atribuição, matriz, texto…)

export type ExpressionError = { code: ExpressionErrorCode; detail?: string };

export type CompileResult =
  { ok: true; normalized: string; fn: RealFn } | { ok: false; error: ExpressionError };

const MAX_INPUT_LENGTH = 200;
const MAX_NODES = 120;

/**
 * Funções permitidas, todas de um argumento e sobre números reais.
 * Usar Math.* em vez do mathjs faz raiz de negativo, log de negativo e
 * (−8)^(1/3) darem NaN, em vez de número complexo: fora do domínio = indefinido.
 */
const FUNCTIONS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log, // logaritmo natural (o "ln" do jogador)
  exp: Math.exp,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

const FN_NAMES = Object.keys(FUNCTIONS).join('|');

/**
 * Converte o que o jogador digita (ou o teclado na tela insere) no dialeto do mathjs.
 * Não valida nada: só reescreve. A validação é feita na árvore.
 */
export function normalize(input: string): string {
  let s = input.trim().toLowerCase();

  // "f(x) = ..." ou "y = ..." no começo
  s = s.replace(/^(f\s*\(\s*x\s*\)|y)\s*=\s*/, '');

  // símbolos unicode do teclado e de quem cola de outro lugar
  s = s
    .replace(/[−–—]/g, '-')
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');

  // vírgula decimal
  s = s.replace(/,/g, '.');

  // nomes em português. Lookaround de letras em vez de \b: em "2sen(x)" não há fronteira entre 2 e s
  s = s
    .replace(/(?<![a-z])sen(?![a-z])/g, 'sin')
    .replace(/(?<![a-z])tg(?![a-z])/g, 'tan')
    .replace(/(?<![a-z])ln(?![a-z])/g, 'log')
    .replace(/(?<![a-z])raiz(?![a-z])/g, 'sqrt');

  // √( ... ) e √x, √2, √pi
  s = s.replace(/√\s*\(/g, 'sqrt(');
  s = s.replace(/√\s*(\d*\.?\d+|x|pi|e)/g, 'sqrt($1)');
  s = s.replace(/√/g, 'sqrt');

  // |x + 1| vira abs(x + 1) (sem barras aninhadas)
  s = s.replace(/\|([^|]+)\|/g, 'abs($1)');

  // função sem parênteses: "sin x", "sin 2x", "log 3"
  s = s.replace(
    new RegExp(`(?<![a-z])(${FN_NAMES})\\s+(\\d*\\.?\\d*x|\\d*\\.?\\d+|pi|e)(?![\\w(])`, 'g'),
    '$1($2)',
  );

  return s;
}

/** Erro de parse do mathjs vira um código que a tela sabe traduzir. */
function parseOrError(text: string): MathNode | ExpressionError {
  try {
    return parse(text);
  } catch (err) {
    return { code: 'syntax', detail: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Percorre a árvore com uma lista branca e devolve uma função JS pura.
 * Qualquer nó fora da lista é recusado. Nada é avaliado pelo mathjs.
 */
function build(node: MathNode, budget: { nodes: number }): RealFn | ExpressionError {
  if (--budget.nodes < 0) return { code: 'tooLong' };

  switch (node.type) {
    case 'ConstantNode': {
      const value = (node as unknown as { value: unknown }).value;
      if (typeof value !== 'number' || !Number.isFinite(value)) return { code: 'forbidden' };
      return () => value;
    }

    case 'SymbolNode': {
      const name = (node as unknown as { name: string }).name;
      if (name === 'x') return (x) => x;
      const c = CONSTANTS[name];
      if (c !== undefined) return () => c;
      return { code: 'unknownSymbol', detail: name };
    }

    case 'ParenthesisNode':
      return build((node as unknown as { content: MathNode }).content, budget);

    case 'OperatorNode': {
      const { fn, args } = node as unknown as { fn: string; args: MathNode[] };
      const built: RealFn[] = [];
      for (const arg of args) {
        const f = build(arg, budget);
        if (typeof f !== 'function') return f;
        built.push(f);
      }
      const [a, b] = built;
      if (args.length === 1 && a) {
        if (fn === 'unaryMinus') return (x) => -a(x);
        if (fn === 'unaryPlus') return a;
      }
      if (args.length === 2 && a && b) {
        switch (fn) {
          case 'add':
            return (x) => a(x) + b(x);
          case 'subtract':
            return (x) => a(x) - b(x);
          case 'multiply':
            return (x) => a(x) * b(x);
          case 'divide':
            return (x) => a(x) / b(x);
          case 'pow':
            return (x) => Math.pow(a(x), b(x));
        }
      }
      return { code: 'forbidden', detail: fn };
    }

    case 'FunctionNode': {
      const { fn, args } = node as unknown as { fn: MathNode; args: MathNode[] };
      const name = fn.type === 'SymbolNode' ? (fn as unknown as { name: string }).name : null;
      if (name === null) return { code: 'forbidden' };

      // x(x + 1), pi(x - 1), e(x): o mathjs lê como chamada, o jogador quis multiplicar
      if ((name === 'x' || name in CONSTANTS) && args.length === 1 && args[0]) {
        const left = build(fn, budget);
        const right = build(args[0], budget);
        if (typeof left !== 'function') return left;
        if (typeof right !== 'function') return right;
        return (x) => left(x) * right(x);
      }

      const impl = FUNCTIONS[name];
      if (!impl) return { code: 'unknownFunction', detail: name };
      if (args.length !== 1 || !args[0]) return { code: 'syntax', detail: name };
      const inner = build(args[0], budget);
      if (typeof inner !== 'function') return inner;
      return (x) => impl(inner(x));
    }

    default:
      return { code: 'forbidden', detail: node.type };
  }
}

/** Normaliza, lê e compila uma expressão em x. Mesma função no navegador e no servidor. */
export function compileExpression(input: string): CompileResult {
  if (input.length > MAX_INPUT_LENGTH) return { ok: false, error: { code: 'tooLong' } };

  const normalized = normalize(input);
  if (normalized === '') return { ok: false, error: { code: 'empty' } };

  const tree = parseOrError(normalized);
  if ('code' in tree) return { ok: false, error: tree };

  const fn = build(tree, { nodes: MAX_NODES });
  if (typeof fn !== 'function') return { ok: false, error: fn };

  return { ok: true, normalized, fn };
}
