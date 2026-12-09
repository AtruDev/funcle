import { beforeEach, describe, expect, it } from 'vitest';
import { generateFunction, mulberry32 } from '../shared/index.ts';
import { localApi } from '../src/game/api.ts';
import { totalPoints, useGame } from '../src/game/store.ts';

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
    expect(s.history.map((r) => r.level)).toEqual([1, 2, 2, 3, 3]);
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
    const a = await api.startRound();
    const b = await api.startRound(a.gameId);
    expect(b.roundId).toBe(a.roundId);
  });

  it('recusa rodada encerrada e partida inexistente', async () => {
    const api = localApi(SEED);
    const a = await api.startRound();
    await api.skipRound(a.roundId);
    await expect(api.skipRound(a.roundId)).rejects.toMatchObject({ code: 'round_finished' });
    await expect(api.startRound('nao-existe')).rejects.toMatchObject({ code: 'game_not_found' });
  });
});
