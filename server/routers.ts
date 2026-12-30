import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import type { GameSettings, WildcardId } from "../shared/quiz/types";
import { DIFFICULTIES, WILDCARD_IDS } from "../shared/quiz/types";
import { parseImport } from "../shared/quiz/import";
import * as repo from "./quiz/repo";
import * as games from "./quiz/gameService";
import { DEFAULT_SETTINGS } from "../shared/quiz/defaults";

const settingsSchema = z.object({
  mode: z.enum(["individual", "equipos"]),
  rounds: z.number().int().min(1).max(20),
  categoryMode: z.enum(["manual", "automatic"]).default("automatic"),
  roundCategories: z.array(z.array(z.number().int().positive()).max(5)).max(20).default([]),
  timeSeconds: z.number().int().min(5).max(180),
  buzzSeconds: z.number().int().min(3).max(120),
  turnsPerPlayer: z.number().int().min(1).max(20).default(5),
  answerMode: z.enum(["pulsadores", "turnos"]),
  wildcards: z.object({
    enabled: z.boolean(),
    uses: z.record(z.enum(WILDCARD_IDS), z.number().int().min(0).max(10)),
    freezeQuestions: z.number().int().min(1).max(10),
  }),
  bets: z.object({ enabled: z.boolean() }),
  steal: z.object({
    enabled: z.boolean(),
    points: z.enum(["completos", "mitad"]),
    maxSteals: z.number().int().min(1).max(10),
  }),
  lightningLastRound: z.boolean(),
  includeDemo: z.boolean(),
});

const difficulty = z.enum(DIFFICULTIES);
const qtype = z.enum(["multiple", "verdadero_falso", "abierta", "visual"]);

const pinSchema = z.object({ pin: z.string().min(1).max(64) });

async function assertPin(pin: string) {
  if (!(await repo.checkAdminPin(pin))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "PIN de administración incorrecto" });
  }
}

const gameId = z.object({ id: z.string().min(4).max(24) });

function wrap<T>(fn: () => Promise<T>): Promise<T> {
  return fn().catch(err => games.toTrpcError(err));
}

const questionInput = z.object({
  categoryId: z.number().int(),
  difficulty,
  type: qtype,
  prompt: z.string().trim().min(3).max(2000),
  correctAnswer: z.string().trim().min(1).max(500),
  options: z.array(z.string().trim().min(1).max(300)).max(8).default([]),
  explanation: z.string().max(2000).nullish(),
  source: z.string().max(512).nullish(),
  imageUrl: z.string().max(1024).nullish(),
  multiplier: z.number().int().min(1).max(10).default(1),
  isDemo: z.boolean().default(false),
});

function validateQuestion(q: z.infer<typeof questionInput>) {
  if (q.type === "multiple") {
    if (q.options.length < 2 || q.options.length > 8) throw new TRPCError({ code: "BAD_REQUEST", message: "Opción múltiple requiere entre 2 y 8 alternativas" });
    if (!q.options.some(o => o.toLocaleLowerCase() === q.correctAnswer.toLocaleLowerCase())) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "La respuesta correcta debe ser una de las alternativas" });
    }
  }
  if (q.type === "verdadero_falso" && !/^(verdadero|falso)$/i.test(q.correctAnswer)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "En verdadero/falso la respuesta debe ser «Verdadero» o «Falso»" });
  }
  if (q.type === "visual" && !q.imageUrl) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Las preguntas visuales requieren una URL de imagen" });
  }
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  game: router({
    create: publicProcedure
      .input(
        z.object({
          title: z.string().trim().max(80).default("Partida"),
          settings: settingsSchema,
          participants: z
            .array(z.object({ name: z.string().trim().min(1).max(40), members: z.array(z.string().trim().max(40)).max(20).default([]) }))
            .min(2)
            .max(10),
        }),
      )
      .mutation(({ input }) =>
        wrap(async () => {
          await repo.ensureSeeded();
          return games.createGame({ ...input, settings: input.settings as GameSettings });
        }),
      ),
    get: publicProcedure.input(gameId).query(({ input }) => wrap(() => games.viewGame(input.id))),
    list: publicProcedure.query(() => wrap(() => repo.listGames())),
    remove: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => repo.deleteGame(input.id).then(() => ({ ok: true })))),
    availableCategories: publicProcedure.input(gameId).query(({ input }) => wrap(() => games.availableForGame(input.id))),

    start: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => games.startGame(input.id))),
    selectCell: publicProcedure
      .input(z.object({ id: z.string(), cellId: z.string().min(3).max(64) }))
      .mutation(({ input }) => wrap(() => games.selectCell(input.id, input.cellId))),
    buzz: publicProcedure.input(z.object({ id: z.string(), playerId: z.string() })).mutation(({ input }) => wrap(() => games.buzz(input.id, input.playerId))),
    answer: publicProcedure
      .input(z.object({ id: z.string(), correct: z.boolean(), chosenOption: z.number().int().nullable() }))
      .mutation(({ input }) => wrap(() => games.answer(input.id, { correct: input.correct, chosenOption: input.chosenOption }))),
    wildcard: publicProcedure
      .input(z.object({ id: z.string(), playerId: z.string(), wildcard: z.enum(WILDCARD_IDS), targetId: z.string().optional() }))
      .mutation(({ input }) => wrap(() => games.wildcard(input.id, { playerId: input.playerId, wildcard: input.wildcard as WildcardId, targetId: input.targetId }))),
    bet: publicProcedure
      .input(z.object({ id: z.string(), playerId: z.string(), amount: z.number().int().min(0).max(1000000) }))
      .mutation(({ input }) => wrap(() => games.bet(input.id, { playerId: input.playerId, amount: input.amount }))),
    next: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => games.next(input.id))),
    skip: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => games.skip(input.id))),
    nextRound: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => games.roundAdvance(input.id))),
    tiebreakAnswer: publicProcedure.input(z.object({ id: z.string(), correct: z.boolean() })).mutation(({ input }) => wrap(() => games.tiebreakAnswer(input.id, input.correct))),
    tiebreakNext: publicProcedure.input(gameId).mutation(({ input }) => wrap(() => games.tiebreakNext(input.id))),
  }),

  catalog: router({
    categories: publicProcedure.query(() => wrap(async () => {
      await repo.ensureSeeded();
      return repo.bankStats();
    })),
    totals: publicProcedure.query(() => wrap(() => repo.questionTotals())),
    summary: publicProcedure.query(() => wrap(() => repo.bankSummary())),
    reviewQueue: publicProcedure.input(pinSchema).query(({ input }) =>
      wrap(async () => {
        if (!(await repo.checkAdminPin(input.pin))) throw new TRPCError({ code: "UNAUTHORIZED", message: "PIN incorrecto" });
        return repo.reviewQueue();
      }),
    ),
    list: publicProcedure
      .input(
        z.object({
          categoryId: z.number().int().optional(),
          difficulty: difficulty.optional(),
          type: qtype.optional(),
          search: z.string().max(200).optional(),
          demo: z.enum(["all", "only", "real"]).default("all"),
          page: z.number().int().min(1).default(1),
          pageSize: z.number().int().min(1).max(200).default(50),
        }),
      )
      .query(({ input }) => wrap(() => repo.listQuestions(input))),
    getQuestion: publicProcedure.input(z.object({ id: z.number().int() })).query(({ input }) => wrap(() => repo.getQuestionSnapshot(input.id))),
  }),

  stats: router({
    overview: publicProcedure.query(() => wrap(() => repo.gamesStats())),
  }),

  config: router({
    defaults: publicProcedure.query(() => wrap(async () => (await repo.getSetting<Partial<GameSettings>>("gameDefaults")) ?? DEFAULT_SETTINGS)),
  }),

  admin: router({
    verify: publicProcedure.input(pinSchema).mutation(({ input }) => wrap(async () => {
      await assertPin(input.pin);
      return { ok: true };
    })),
    changePin: publicProcedure
      .input(z.object({ pin: z.string(), newPin: z.string().min(4).max(32) }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        await repo.setSetting("adminPin", input.newPin);
        return { ok: true };
      })),
    saveDefaults: publicProcedure
      .input(z.object({ pin: z.string(), defaults: settingsSchema.partial() }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        await repo.setSetting("gameDefaults", input.defaults);
        return { ok: true };
      })),
    createQuestion: publicProcedure
      .input(z.object({ pin: z.string(), question: questionInput }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        validateQuestion(input.question);
        const q = input.question;
        await repo.insertQuestions([
          {
            uid: nanoid(14),
            categoryId: q.categoryId,
            difficulty: q.difficulty,
            type: q.type,
            prompt: q.prompt,
            correctAnswer: q.correctAnswer,
            options: q.options,
            explanation: q.explanation ?? null,
            source: q.source ?? null,
            imageUrl: q.imageUrl ?? null,
            multiplier: q.multiplier,
            isDemo: q.isDemo,
          },
        ]);
        return { ok: true };
      })),
    updateQuestion: publicProcedure
      .input(z.object({ pin: z.string(), id: z.number().int(), question: questionInput }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        validateQuestion(input.question);
        const q = input.question;
        await repo.updateQuestion(input.id, {
          categoryId: q.categoryId,
          difficulty: q.difficulty,
          type: q.type,
          prompt: q.prompt,
          correctAnswer: q.correctAnswer,
          options: q.options,
          explanation: q.explanation ?? null,
          source: q.source ?? null,
          imageUrl: q.imageUrl ?? null,
          multiplier: q.multiplier,
          isDemo: q.isDemo,
        });
        return { ok: true };
      })),
    deleteQuestion: publicProcedure
      .input(z.object({ pin: z.string(), id: z.number().int() }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        await repo.deleteQuestion(input.id);
        return { ok: true };
      })),
    import: publicProcedure
      .input(z.object({ pin: z.string(), text: z.string().max(5_000_000), format: z.enum(["auto", "csv", "json"]).default("auto"), dryRun: z.boolean().default(false) }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        const parsed = parseImport(input.text, input.format);
        const existing = await repo.listCategories(true);
        const bySlug = new Map(existing.map(c => [c.slug, c]));
        const unknown = [...new Set(parsed.questions.filter(q => !bySlug.has(q.categorySlug)).map(q => q.categoryName))];
        const unknownSlugs = [...new Set(parsed.questions.filter(q => !bySlug.has(q.categorySlug)).map(q => q.categorySlug))];
        if (input.dryRun) {
          return { imported: 0, errors: parsed.errors, toImport: parsed.questions.length, unknownCategories: unknown, dryRun: true };
        }
        for (const [i, name] of unknown.entries()) {
          try {
            await repo.createCategory({ name, color: "#C8102E" });
          } catch {
            void i;
          }
        }
        void unknownSlugs;
        const cats = await repo.listCategories(true);
        const catMap = new Map(cats.map(c => [c.slug, c.id]));
        const rows = parsed.questions
          .filter(q => catMap.has(q.categorySlug))
          .map(q => ({
            uid: nanoid(14),
            categoryId: catMap.get(q.categorySlug)!,
            difficulty: q.difficulty,
            type: q.type,
            prompt: q.prompt,
            correctAnswer: q.correctAnswer,
            options: q.options,
            explanation: q.explanation,
            source: q.source,
            imageUrl: q.imageUrl,
            multiplier: q.multiplier,
            context: q.context,
            isDemo: false,
          }));
        const imported = await repo.insertQuestions(rows);
        return { imported, errors: parsed.errors, toImport: parsed.questions.length, unknownCategories: unknown, dryRun: false };
      })),
    duplicates: publicProcedure
      .input(pinSchema)
      .query(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        return repo.findDuplicates();
      })),
    createCategory: publicProcedure
      .input(z.object({ pin: z.string(), name: z.string().trim().min(2).max(60), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        const slug = await repo.createCategory({ name: input.name, color: input.color });
        return { slug };
      })),
    updateCategory: publicProcedure
      .input(z.object({ pin: z.string(), id: z.number().int(), name: z.string().trim().min(2).max(60).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), active: z.boolean().optional() }))
      .mutation(({ input }) => wrap(async () => {
        await assertPin(input.pin);
        await repo.updateCategory(input.id, { name: input.name, color: input.color, active: input.active });
        return { ok: true };
      })),
    stats: publicProcedure.query(() => wrap(() => repo.gamesStats())),
  }),
});

export type AppRouter = typeof appRouter;
