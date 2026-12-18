import {
  CognitoIdentityProviderClient,
  SignUpCommand,
  ConfirmSignUpCommand,
  ResendConfirmationCodeCommand,
  InitiateAuthCommand,
  GetUserCommand,
  GlobalSignOutCommand,
  ForgotPasswordCommand,
  ConfirmForgotPasswordCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { check } from "./shift.mjs";
import { enroll, access } from "./team.mjs";
import { get } from "./store.mjs";
import { db } from "./store.mjs";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { audit } from "./ledger.mjs";
import { recordLogin } from "./activity.mjs";
import { gmailHint } from "../email.mjs";
const cognito = new CognitoIdentityProviderClient({ maxAttempts: 2 });
export async function authenticate(token) {
  check(token, "Sign in to continue.", 401);
  const user = await cognito.send(new GetUserCommand({ AccessToken: token }));
  const claims = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  );
  check(
    claims.client_id === process.env.WL_CLIENT && claims.token_use === "access",
    "Unexpected session.",
    401,
  );
  const attrs = Object.fromEntries(
    user.UserAttributes.map((x) => [x.Name, x.Value]),
  );
  check(
    attrs.email_verified === "true" && attrs.sub,
    "Verify your email first.",
    403,
  );
  const identity = { email: attrs.email.toLowerCase(), sub: attrs.sub };
  if (process.env.WL_GOVERNED === "on") {
    const m = await get("MEMBERS", identity.sub);
    check(
      !m ||
        (m.email === identity.email &&
          (!m.owner || identity.email === process.env.WL_COORDINATOR)),
      "Verified address changed. Contact the owner.",
      403,
    );
  }
  return identity;
}
export async function auth(a, token, cookies) {
  const ClientId = process.env.WL_CLIENT;
  const cookie = (value, life) =>
    cookies.push(
      "__Host-wl=" +
        value +
        "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
        life,
    );
  if (a.type === "logout") {
    cookie("", 0);
    if (token)
      await cognito
        .send(new GlobalSignOutCommand({ AccessToken: token }))
        .catch(() => {});
    return { ok: true };
  }
  if (a.type === "me") {
    if (!token) return null;
    const user = await authenticate(token);
    return (await get("MEMBERS", user.sub)) || { ...user, status: "register" };
  }
  if (a.type === "request") return enroll(await authenticate(token), a.role);
  const Username = String(a.email || "")
    .trim()
    .toLowerCase();
  check(
    Username.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Username),
    "Enter your email address.",
  );
  const input = { ClientId, Username },
    Password = a.password,
    ConfirmationCode = a.code;
  switch (a.type) {
    case "signup":
      check(access.includes(a.role), "Choose your requested role.");
      check(
        !gmailHint(Username),
        "Check the spelling of your Gmail address before registering.",
      );
      await cognito.send(
        new SignUpCommand({
          ...input,
          Password,
          UserAttributes: [{ Name: "email", Value: Username }],
        }),
      );
      break;
    case "confirm":
      await cognito.send(
        new ConfirmSignUpCommand({ ...input, ConfirmationCode }),
      );
      break;
    case "resend":
      check(
        !gmailHint(Username),
        "Check the spelling of your email before requesting a code.",
      );
      await cognito.send(new ResendConfirmationCodeCommand(input));
      break;
    case "forgot":
      await cognito.send(new ForgotPasswordCommand(input));
      break;
    case "reset":
      await cognito.send(
        new ConfirmForgotPasswordCommand({
          ...input,
          ConfirmationCode,
          Password,
        }),
      );
      break;
    case "login": {
      const session = await cognito.send(
        new InitiateAuthCommand({
          ClientId,
          AuthFlow: "USER_PASSWORD_AUTH",
          AuthParameters: { USERNAME: Username, PASSWORD: Password },
        }),
      );
      const accessToken = session.AuthenticationResult?.AccessToken;
      check(accessToken, "Sign-in challenge unavailable.", 401);
      const user = await authenticate(accessToken);
      let member = await get("MEMBERS", user.sub);
      if (
        (!member &&
          (a.role ||
            (await get("INVITE", user.email))?.expiresAt >
              Date.now() / 1000)) ||
        (!member?.owner &&
          user.email === process.env.WL_COORDINATOR.toLowerCase())
      )
        member = await enroll(user, a.role);
      if (member && process.env.WL_GOVERNED === "on") {
        member = await recordLogin(await get("MEMBERS", user.sub));
      } else if (member)
        await db.send(
          new PutCommand(
            audit(user.sub, "session", "Signed in", "Account").Put,
          ),
        );
      cookie(accessToken, session.AuthenticationResult.ExpiresIn);
      return member || { ...user, status: "register" };
    }
    default:
      check(false, "Unsupported action.");
  }
  return { ok: true };
}
