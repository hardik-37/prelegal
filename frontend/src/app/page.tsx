import { AuthGate } from "@/components/AuthGate";
import { DocumentCreator } from "@/components/DocumentCreator";
import { loadDocuments } from "@/lib/documents/loadDocuments";

const loaded = loadDocuments();

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <AuthGate>
        <DocumentCreator {...loaded} />
      </AuthGate>
    </main>
  );
}
