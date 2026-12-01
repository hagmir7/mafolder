import AuthForm from "@/components/AuthForm";
import { privateMetadata } from "@/lib/seo";
export const metadata = privateMetadata("Create account");
export default function Page() {
  return <AuthForm mode="register" />;
}
