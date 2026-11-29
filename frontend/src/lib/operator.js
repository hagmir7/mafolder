export const operatorName = process.env.SITE_OPERATOR_NAME?.trim() || "MaFolder";
const email = process.env.SITE_SUPPORT_EMAIL?.trim() || "contact@mafolder.com";
export const supportEmail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : "";
