import { SearchHotels } from "@/components/search-hotels";

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  return (
    <SearchHotels
      initialCity={single(params.city)}
      initialQuery={single(params.q)}
    />
  );
}
