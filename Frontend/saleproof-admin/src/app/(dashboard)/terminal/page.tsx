import PageHeader from "@/components/PageHeader";
import Terminal from "@/components/Terminal";

export default function TerminalPage() {
  return (
    <>
      <PageHeader title="Terminal" desc="Type commands instead of clicking buttons. Type help to see them all." />
      <Terminal />
    </>
  );
}