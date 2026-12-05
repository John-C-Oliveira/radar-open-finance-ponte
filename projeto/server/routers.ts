import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { getMarketSnapshot, refreshMarketSnapshot } from "./openFinance";

const verticalInput = z.object({ vertical: z.enum(["conta", "investimentos"]) });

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
  market: router({
    snapshot: publicProcedure.input(verticalInput).query(({ input }) => getMarketSnapshot(input.vertical)),
    refresh: publicProcedure.input(verticalInput).mutation(({ input }) => refreshMarketSnapshot(input.vertical)),
  }),
});

export type AppRouter = typeof appRouter;
