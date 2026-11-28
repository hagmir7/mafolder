export const operatorName = process.env.SITE_OPERATOR_NAME?.trim() || "Parcel service operator";
const email = process.env.SITE_SUPPORT_EMAIL?.trim() || "contact@Parcel.com";
export const supportEmail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : "";
