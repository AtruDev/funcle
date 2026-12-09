import { beforeEach, describe, expect, it } from 'vitest';
import { HINT_COSTS, generateDaily, generateFunction, mulberry32 } from '../shared/index.ts';
import { localApi } from '../src/game/api.ts';
import { totalPoints, totalSolved, useGame } from '../src/game/store.ts';

const SEED = 1234;
/** Primeira função que a API local sorteia com essa semente. */
const firstExpression = () => generateFunction(1, mulberry32(SEED)).expression;

const game = () => useGame.getState();

beforeEach(() => {
  game().setApi(localApi(SEED));
});

describe('partida', () => {
  it('começa na rodada 1 de 5, sem expressão no cliente', async () => {
    await game().start();
    const r = game().current!;
    expect(r.roundIndex).toBe(0);
    expect(r.totalRounds).toBe(5);
    expect(r.level).toBe(1);
    expect(r.samples).toHaveLength(401);
    expect(r).not.toHaveProperty('expression');
    expect(game().answer).toBeNull();
  });

  it('erro de sintaxe não gasta tentativa', async () => {
    await game().start();
    await game().submit('2(x');
    expect(game().feedback?.kind).toBe('error');
    expect(game().current?.attempts).toBe(0);
  });

  it('palpite errado conta tentativa e mostra a proximidade', async () => {
    await game().start();
    await game().submit('x + 100');
    expect(game().current?.attempts).toBe(1);
    expect(game().feedback).toEqual({ kind: 'wrong', proximity: 0 });
    expect(game().answer).toBeNull();
  });

  it('acerto na segunda tentativa vale 80 e revela a resposta', async () => {
    await game().start();
    await game().submit('x + 100');
    await game().submit(firstExpression());
    expect(game().current?.status).toBe('solved');
    expect(game().current?.points).toBe(80);
    expect(game().answer).toBe(firstExpression());
    expect(totalPoints(game())).toBe(80);
  });

  it('não testa de novo depois de acertar', async () => {
    await game().start();
    await game().submit(firstExpression());
    await game().submit('x');
    expect(game().current?.attempts).toBe(1);
  });

  it('pular revela a resposta e dá 0 pontos', async () => {
    await game().start();
    await game().skip();
    expect(game().current?.status).toBe('skipped');
    expect(game().current?.points).toBe(0);
    expect(game().answer).toBe(firstExpression());
  });

  it('não avança com a rodada em andamento', async () => {
    await game().start();
    await game().next();
    expect(game().current?.roundIndex).toBe(0);
  });

  it('joga as 5 rodadas e termina com o histórico', async () => {
    await game().start();
    await game().submit(firstExpression());
    await game().next();
    for (let i = 1; i < 5; i++) {
      expect(game().current?.roundIndex).toBe(i);
      await game().skip();
      await game().next();
    }
    const s = game();
    expect(s.finished).toBe(true);
    expect(s.history.map((r) => r.level)).toEqual([1, 2, 3, 4, 5]);
    expect(s.history.map((r) => r.status)).toEqual([
      'solved',
      'skipped',
      'skipped',
      'skipped',
      'skipped',
    ]);
    expect(s.history.every((r) => r.expression.length > 0)).toBe(true);
    expect(totalPoints(s)).toBe(100);
  });

  it('jogar de novo começa uma partida nova', async () => {
    await game().start();
    const firstGame = game().gameId;
    await game().start();
    expect(game().gameId).not.toBe(firstGame);
    expect(game().history).toEqual([]);
    expect(game().finished).toBe(false);
  });
});

describe('API local', () => {
  it('com o gameId devolve a rodada em andamento', async () => {
    const api = localApi(SEED);
    const a = await api.startRound('classic');
    const b = await api.startRound('classic', a.gameId);
    expect(b.roundId).toBe(a.roundId);
  });

  it('recusa rodada encerrada e partida inexistente', async () => {
    const api = localApi(SEED);
    const a = await api.startRound('classic');
    await api.skipRound(a.roundId);
    await expect(api.skipRound(a.roundId)).rejects.toMatchObject({ code: 'round_finished' });
    await expect(api.startRound('classic', 'nao-existe')).rejects.toMatchObject({
      code: 'game_not_found',
    });
  });
});

describe('dicas', () => {
  it('f(0) desconta 10 e revela o valor', async () => {
    await game().start();
    await game().hint('f0');
    const r = game().current!;
    expect(r.hintCost).toBe(HINT_COSTS.f0);
    expect(r.hints).toEqual([{ kind: 'f0', value: r.samples[200] }]);
  });

  it('a mesma dica não cobra duas vezes', async () => {
    await game().start();
    await game().hint('roots');
    await game().hint('roots');
    expect(game().current?.hintCost).toBe(15);
    expect(game().current?.hints).toHaveLength(1);
  });

  it('acerto com dicas: 100 − custo', async () => {
    await game().start();
    await game().hint('family');
    await game().hint('f0');
    expect(game().current?.hints.find((h) => h.kind === 'family')).toEqual({
      kind: 'family',
      family: 'line',
    });
    await game().submit(firstExpression());
    expect(game().current?.points).toBe(65);
  });

  it('o mínimo continua 20', async () => {
    await game().start();
    for (const k of ['f0', 'roots', 'family'] as const) await game().hint(k);
    for (let i = 0; i < 3; i++) await game().submit(`x + ${100 + i}`);
    await game().submit(firstExpression());
    expect(game().current?.points).toBe(20);
  });

  it('sem dica com a rodada encerrada', async () => {
    await game().start();
    await game().skip();
    await game().hint('f0');
    expect(game().current?.hints).toEqual([]);
  });
});

describe('infinito', () => {
  it('começa com 3 vidas e 6 tentativas por rodada', async () => {
    await game().start('infinite');
    const r = game().current!;
    expect(r.mode).toBe('infinite');
    expect(r.lives).toBe(3);
    expect(r.maxAttempts).toBe(6);
    expect(r.totalRounds).toBeNull();
  });

  it('6 erros perdem a rodada e custam uma vida', async () => {
    await game().start('infinite');
    for (let i = 0; i < 6; i++) await game().submit(`x + ${100 + i}`);
    expect(game().current?.status).toBe('failed');
    await game().next();
    expect(game().current?.lives).toBe(2);
  });

  it('acaba depois de perder 3 rodadas, contando os acertos', async () => {
    await game().start('infinite');
    await game().submit(firstExpression());
    await game().next();
    expect(game().current?.lives).toBe(3);
    expect(game().current?.solved).toBe(1);
    for (let i = 0; i < 3; i++) {
      await game().skip();
      await game().next();
    }
    expect(game().finished).toBe(true);
    expect(game().history).toHaveLength(4);
    expect(totalSolved(game())).toBe(1);
  });
});

describe('desafio do dia', () => {
  const DATE = '2026-12-09';
  const answer = () => generateDaily(DATE).expression;
  const dailyApi = () => localApi(SEED, () => DATE);

  it('uma rodada, 6 tentativas, a função do dia', async () => {
    game().setApi(dailyApi());
    await game().start('daily');
    const r = game().current!;
    expect(r.mode).toBe('daily');
    expect(r.totalRounds).toBe(1);
    expect(r.maxAttempts).toBe(6);
    expect(r.dailyDate).toBe(DATE);
    expect(r).not.toHaveProperty('expression');
    await game().submit(answer());
    expect(game().current?.status).toBe('solved');
  });

  it('não tem dicas', async () => {
    game().setApi(dailyApi());
    await game().start('daily');
    await game().hint('f0');
    expect(game().current?.hints).toHaveLength(0);
    expect(game().feedback).toEqual({ kind: 'server', code: 'hints_not_allowed' });
  });

  it('acerto vai para o resultado com as tentativas da grade', async () => {
    game().setApi(dailyApi());
    await game().start('daily');
    await game().submit('x + 100');
    await game().submit(answer());
    await game().next();
    expect(game().finished).toBe(true);
    const [done] = game().history;
    expect(done?.history.map((a) => a.correct)).toEqual([false, true]);
    expect(done?.expression).toBe(answer());
    expect(done?.dailyDate).toBe(DATE);
  });

  it('voltar depois de jogar mostra o resultado, sem rodada nova', async () => {
    const api = dailyApi();
    game().setApi(api);
    await game().start('daily');
    await game().skip();
    await game().start('daily');
    expect(game().finished).toBe(true);
    expect(game().history[0]?.status).toBe('skipped');
    expect(game().history[0]?.expression).toBe(answer());
  });
});
