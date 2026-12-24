import { createAuthHandler } from "../extensions/render-kit/src/auth-server.mjs";

export default createAuthHandler({
  email: process.env.CARLO_LOGIN_EMAIL,
  salt: process.env.CARLO_PASSWORD_SALT,
  hash: process.env.CARLO_PASSWORD_HASH,
  hosted: true,
  sessionSecret: process.env.CARLO_SESSION_SECRET,
});
