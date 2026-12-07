import pino from "pino";
import { env } from "./env";

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  transport:
    env.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          // Request entries read as one line in the terminal; errors keep their stack.
          options: {
            colorize: true,
            translateTime: "HH:MM:ss",
            ignore: "pid,hostname,req,res,responseTime",
          },
        }
      : undefined,
  redact: ["req.headers.cookie", "req.headers.authorization", "res.headers['set-cookie']"],
});
