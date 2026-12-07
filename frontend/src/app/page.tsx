import { NdaCreator } from "@/components/NdaCreator";
import { loadStandardTerms } from "@/lib/nda/loadStandardTerms";

const terms = loadStandardTerms();

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <NdaCreator terms={terms} />
    </main>
  );
}
