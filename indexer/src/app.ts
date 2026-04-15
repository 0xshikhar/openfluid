import express, { type Express } from 'express';
import { BalanceService } from './services/balance';
import { SimpleCache } from './services/cache';
import { createRoutes } from './api/routes';
import { QueryService } from './services/query';

export interface AppDependencies {
  query: QueryService;
  balance: BalanceService;
  cache: SimpleCache<unknown>;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(express.json());
  app.use(createRoutes(deps.query, deps.balance, deps.cache));
  return app;
}
