export type CatalogPage<T> = {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};

const CATALOG_PAGE_SIZE = 100; // Límite máximo admitido por PaginationQuery del API.
const INVALID_PAGE = "El servidor devolvió un catálogo incompleto.";
const CHANGED_CATALOG = "El catálogo cambió mientras se cargaba. Vuelve a intentarlo.";

/**
 * Los selectores necesitan el catálogo completo. Paginamos secuencialmente
 * con el tamaño máximo aceptado por el API y acotamos el recorrido a las
 * páginas anunciadas en la primera respuesta. Nunca devolvemos datos parciales.
 */
export async function collectCatalogPages<T extends { id: number }>(
  fetchPage: (page: number, limit: number) => Promise<CatalogPage<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  async function read(page: number) {
    signal?.throwIfAborted();
    const result = await fetchPage(page, CATALOG_PAGE_SIZE);
    signal?.throwIfAborted();
    const meta = result?.meta;
    if (
      !meta ||
      !Array.isArray(result.data) ||
      !Number.isSafeInteger(meta.total) ||
      meta.total < 0 ||
      meta.page !== page ||
      meta.limit !== CATALOG_PAGE_SIZE ||
      meta.totalPages !== Math.ceil(meta.total / meta.limit) ||
      result.data.length !== Math.min(meta.limit, Math.max(0, meta.total - (page - 1) * meta.limit))
    ) {
      throw new Error(INVALID_PAGE);
    }
    return result;
  }

  const first = await read(1);
  const rows: T[] = [];
  const ids = new Set<number>();
  function append(items: T[]) {
    for (const item of items) {
      if (!Number.isSafeInteger(item?.id) || ids.has(item.id)) {
        throw new Error(CHANGED_CATALOG);
      }
      ids.add(item.id);
      rows.push(item);
    }
  }

  append(first.data);
  for (let page = 2; page <= first.meta.totalPages; page++) {
    const next = await read(page);
    if (next.meta.total !== first.meta.total) {
      throw new Error(CHANGED_CATALOG);
    }
    append(next.data);
  }
  return rows;
}
