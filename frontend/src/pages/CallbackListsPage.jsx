import SalesPageLayout from "../components/SalesPageLayout";
import QuoteCallbackLists from "./QuoteCallbackLists";

export default function CallbackListsPage() {
  return (
    <SalesPageLayout title="Call Back Lists" contentStyle={{ overflow: "hidden", gap: "12px" }}>
      <QuoteCallbackLists />
    </SalesPageLayout>
  );
}
