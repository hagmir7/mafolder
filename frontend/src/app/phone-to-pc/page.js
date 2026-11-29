import DeviceReceiver from "@/components/DeviceReceiver";
import { privateMetadata } from "@/lib/seo";

export const metadata = privateMetadata("Phone to PC");
export default function Page() { return <DeviceReceiver />; }
