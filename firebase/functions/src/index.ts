import { initializeApp } from "firebase-admin/app";

initializeApp();

export { ping } from "./ping.js";
export { onUserCreated } from "./auth/onUserCreated.js";
export { requestEmailCode, verifyEmailCode } from "./auth/emailCode.js";
