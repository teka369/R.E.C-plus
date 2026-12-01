import * as Sentry from "@sentry/nextjs";
import { sentryV10DataCollection } from "./lib/sentry-data-collection";

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    dataCollection: sentryV10DataCollection,
    tracesSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: 0.1,
    debug: false,
    environment: process.env.NODE_ENV,
  });
}
