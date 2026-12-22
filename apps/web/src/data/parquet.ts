import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

/**
 * Read a processed parquet file into plain objects.
 *
 * This is the only place that knows about hyparquet: charts consume the
 * returned objects, so the reader can be swapped without touching them.
 */
export async function readParquet(
  url: string,
): Promise<Record<string, unknown>[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`failed to load ${url}: ${response.status}`);
  }
  const file = await response.arrayBuffer();
  return parquetReadObjects({ file, compressors }) as Promise<
    Record<string, unknown>[]
  >;
}
