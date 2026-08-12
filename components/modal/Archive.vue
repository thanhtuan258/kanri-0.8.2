<!-- SPDX-FileCopyrightText: Copyright (c) 2022-2025 trobonox <hello@trobo.dev> -->
<!-- -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!--
Kanri is an offline Kanban board app made using Tauri and Nuxt.
Copyright (C) 2022-2025 trobonox <hello@trobo.dev>

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>. -->

<template>
  <Modal @close-modal="$emit('closeModal')">
    <template #content>
      <div class="flex max-h-[70vh] w-[36rem] max-w-[80vw] flex-col">
        <div class="mb-4 flex flex-row items-center justify-between gap-4">
          <h1 class="text-2xl font-bold">
            {{ $t("modals.archive.title") }}
          </h1>

          <XMarkIcon
            class="text-accent-hover size-6 cursor-pointer"
            @click="$emit('closeModal')"
          />
        </div>

        <input
          v-if="archivedCards.length > 0"
          v-model="searchQuery"
          :placeholder="$t('modals.archive.searchPlaceholder')"
          class="bg-elevation-2 text-normal mb-3 rounded-md px-3 py-1.5 outline-none"
          maxlength="200"
          type="text"
        />

        <p v-if="archivedCards.length === 0" class="text-dim-2 py-6 text-center">
          {{ $t("modals.archive.empty") }}
        </p>

        <p
          v-else-if="visibleCards.length === 0"
          class="text-dim-2 py-6 text-center"
        >
          {{ $t("modals.archive.noResults") }}
        </p>

        <div v-else class="custom-scrollbar flex flex-col gap-2 overflow-y-auto">
          <div
            v-for="entry in visibleCards"
            :key="entry.index"
            class="bg-elevation-2 flex flex-row items-start justify-between gap-4 rounded-md p-3"
          >
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="break-words font-medium">{{
                entry.item.card.name
              }}</span>
              <span class="text-dim-3 text-sm">
                {{ entry.item.columnTitle }} &middot;
                {{ formatArchivedAt(entry.item.archivedAt) }}
              </span>
            </div>

            <div class="flex shrink-0 flex-row items-center gap-2">
              <Tooltip direction="top">
                <template #trigger>
                  <PhArrowCounterClockwise
                    class="text-accent-hover size-5 cursor-pointer"
                    @click="$emit('restoreCard', entry.index)"
                  />
                </template>
                <template #content>{{
                  $t("modals.archive.restoreAction")
                }}</template>
              </Tooltip>

              <Tooltip direction="top">
                <template #trigger>
                  <PhTrash
                    class="size-5 cursor-pointer hover:text-red-500"
                    @click="$emit('deleteCard', entry.index)"
                  />
                </template>
                <template #content>{{
                  $t("modals.archive.deleteAction")
                }}</template>
              </Tooltip>
            </div>
          </div>
        </div>

        <button
          v-if="archivedCards.length > 0"
          class="bg-elevation-2 bg-elevation-3-hover transition-button mt-4 self-end rounded-md px-4 py-1 text-red-500"
          @click="$emit('clearArchive')"
        >
          {{ $t("modals.archive.clearAction") }}
        </button>
      </div>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import type { ArchivedCard } from "@/types/kanban-types";

import { formatRelativeDueDate } from "~/utils/dueDateUtils";
import { useLiveTime } from "~/composables/useLiveTime";
import { XMarkIcon } from "@heroicons/vue/24/solid";
import { PhArrowCounterClockwise, PhTrash } from "@phosphor-icons/vue";

const props = defineProps<{
  archivedCards: Array<ArchivedCard>;
}>();

defineEmits<{
  (e: "clearArchive"): void;
  (e: "closeModal"): void;
  (e: "deleteCard", index: number): void;
  (e: "restoreCard", index: number): void;
}>();

const { locale } = useI18n();
const now = useLiveTime();

const searchQuery = ref("");

// The index is carried alongside the item because the parent mutates the
// original array — filtering must not shift which entry gets restored.
const visibleCards = computed(() => {
  const entries = props.archivedCards.map((item, index) => ({ index, item }));
  const query = searchQuery.value.trim().toLowerCase();

  const filtered = query
    ? entries.filter(
        ({ item }) =>
          item.card.name.toLowerCase().includes(query) ||
          item.columnTitle.toLowerCase().includes(query)
      )
    : entries;

  // Most recently archived first.
  return [...filtered].sort(
    (a, b) =>
      new Date(b.item.archivedAt).getTime() -
      new Date(a.item.archivedAt).getTime()
  );
});

const formatArchivedAt = (archivedAt: Date | string) =>
  formatRelativeDueDate(archivedAt, now.value, locale.value);
</script>
