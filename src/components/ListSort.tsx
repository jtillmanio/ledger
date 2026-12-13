"use client";

import ChipMenu from "@/components/ChipMenu";
import {
  listSortChipName, listSortChipText, listSortChoices, type Dir, type GroupList, type ListParams, type ListSort as ListSortName,
} from "@/lib/list-sort";

/**
 * A group list's *Sort* (task 5.47, D-227 (2)): the Library's dropdown chip (`ChipMenu`, as `BookSort` draws it) on
 * `/progress`, `/books/series`, `/books/universes` and `/books/shelves`, with the list's own sorts
 * (`src/lib/list-sort.ts`), its default first. Every choice is a link through `listHref`, so the list's own
 * parameters (`?medium=`, `?show=`) stay and a reload keeps the order. The choices are built here, in the browser,
 * as the Library's are (D-175). Shared, not a books component: Progress is across media.
 */
export default function ListSort({ list, params, sort, dir }: { list: GroupList; params: ListParams; sort: ListSortName; dir: Dir }) {
  return (
    <ChipMenu text={listSortChipText(sort, dir)} name={listSortChipName(sort, dir)} group="Sort"
      choices={listSortChoices(list, params, sort, dir)} />
  );
}
