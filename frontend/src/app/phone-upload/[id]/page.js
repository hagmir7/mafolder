"use client";
import { use } from "react";
import PhoneUpload from "@/components/PhoneUpload";
export default function Page({ params }) { const { id } = use(params); return <PhoneUpload id={id} />; }
