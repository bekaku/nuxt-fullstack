<script setup lang="ts">
import z from "zod";
import type { LabelValue, ResponseEntity } from "~/types/common";
import type { AppRole, Permission, PermissionType } from "~/types/models";

definePageMeta({
  pageName: "model.appRole.table",
  requiresPermission: ["app_role_view", "app_role_add", "app_role_edit"]
});

const { t, te } = useLang();
const api = useApi();
const schema = z.object({
  name: z
    .string()
    .min(1, t("error.validateRequireField"))
    .describe(
      uiConfig({
        label: t("model.appRole.name"),
        ui: {
          type: "text",
          required: true,
          clearable: true,
          maxlength: 125
        }
      })
    ),
  active: z
    .any()
    .describe(
      uiConfig({
        label: t("base.status"),
        ui: {
          type: "checkbox",
          separator: true
        }
      })
    )
    .optional(),
  selectdPermissions: z
    .array(z.string())
    .describe(
      uiConfig({
        label: t("model.permission.table"),
        ui: {
          type: "checkbox"
        }
      })
    )
    .optional()
});
type Schema = z.output<typeof schema>;
const state = ref<Partial<Schema>>({
  name: "",
  active: true,
  selectdPermissions: [],
});

const {
  crudAction,
  loading,
  crudName,
  isEditMode,
  onDelete,
  onBack,
  onEnableEditForm,
  onSubmit,
  preFectData,
} = useCrudForm<AppRole>(
  {
    crudName: "AppRole",
    methodPutIncludeId: false,
    methodPut: "POST",
    fectchDataOnLoad: true,
  },
  state,
);

const { data: permissions, pending } = await useAsyncData<Permission[]>(
  "permission-all",
  async () => {
    const response = await api<ResponseEntity<Permission[]>>(
      "/api/permission/findAllPermission",
    );
    return response.data || [];
  },
);

const searchQuery = ref("");
const expandedModules = ref<Record<string, boolean>>({});

type CrudActionKey = "list" | "view" | "add" | "edit" | "delete";

const CRUD_COLUMNS: {
  key: CrudActionKey;
  labelKey: string;
  color: "success" | "info" | "primary" | "warning" | "error";
}[] = [
  { key: "list", labelKey: "base.list", color: "success" },
  { key: "view", labelKey: "base.view", color: "info" },
  { key: "add", labelKey: "base.create", color: "primary" },
  { key: "edit", labelKey: "base.edit", color: "warning" },
  { key: "delete", labelKey: "base.delete", color: "error" }
];

const NON_CRUD_ORDER: {
  type: Exclude<PermissionType, "CRUD">;
  labelKey: string;
}[] = [
  { type: "REPORT", labelKey: "base.permissionReportTitle" },
  { type: "FEATURE", labelKey: "base.permissionFeatureTitle" },
  { type: "OTHER", labelKey: "base.permissionOtherTitle" }
];

interface CrudModuleRow {
  module: string;
  actions: Partial<Record<CrudActionKey, Permission>>;
  extras: Permission[];
  allIds: string[];
}

const getPermId = (perm: Permission): string => {
  return perm.id !== null && perm.id !== undefined ? String(perm.id) : "";
};

const detectCrudAction = (code: string): CrudActionKey | null => {
  const matched = CRUD_COLUMNS.find(col => code.endsWith(`_${col.key}`));
  return matched ? matched.key : null;
};

const getModuleLabel = (moduleName: string): string => {
  const camelName = snakeToCamel(moduleName);
  const key = `model.${camelName}.table`;
  if (te(key)) {
    return t(key);
  }
  return moduleName.replace(/_/g, " ");
};

const filteredPermissions = computed<Permission[]>(() => {
  if (!permissions.value) return [];
  const query = searchQuery.value.toLowerCase().trim();
  if (!query) return permissions.value;

  return permissions.value.filter((item) => {
    const moduleName = item.module || "other";
    const codeMatch = item.code?.toLowerCase().includes(query) || false;
    const descMatch = item.description?.toLowerCase().includes(query) || false;
    const moduleMatch = moduleName.toLowerCase().includes(query);
    const moduleLabelMatch = getModuleLabel(moduleName)
      .toLowerCase()
      .includes(query);
    return codeMatch || descMatch || moduleMatch || moduleLabelMatch;
  });
});

const crudRows = computed<CrudModuleRow[]>(() => {
  const grouped = new Map<string, CrudModuleRow>();

  for (const item of filteredPermissions.value) {
    if (item.operationType && item.operationType !== "CRUD") continue;

    const moduleName = item.module || "other";
    let row = grouped.get(moduleName);
    if (!row) {
      row = {
        module: moduleName,
        actions: {},
        extras: [],
        allIds: []
      };
      grouped.set(moduleName, row);
    }

    const id = getPermId(item);
    if (id) row.allIds.push(id);

    const action = detectCrudAction(item.code);
    if (action && !row.actions[action]) {
      row.actions[action] = item;
    } else {
      row.extras.push(item);
    }
  }

  return Array.from(grouped.values()).sort((a, b) =>
    a.module.localeCompare(b.module)
  );
});

const nonCrudGroups = computed(() => {
  return NON_CRUD_ORDER.map((group) => {
    const items = filteredPermissions.value.filter(
      item => item.operationType === group.type
    );
    const ids = items.map(getPermId).filter(Boolean);
    return {
      type: group.type,
      labelKey: group.labelKey,
      items,
      ids
    };
  }).filter(group => group.items.length > 0);
});

const isPermSelected = (perm: Permission): boolean => {
  const id = getPermId(perm);
  if (!id || !state.value.selectdPermissions) return false;
  return state.value.selectdPermissions.includes(id);
};

const togglePermission = (id: string, isChecked: boolean) => {
  if (!id) return;
  if (!state.value.selectdPermissions) {
    state.value.selectdPermissions = [];
  }

  if (isChecked) {
    if (!state.value.selectdPermissions.includes(id)) {
      state.value.selectdPermissions.push(id);
    }
  } else {
    state.value.selectdPermissions = state.value.selectdPermissions.filter(
      item => item !== id
    );
  }
};

const toggleManyPermissions = (
  ids: string[],
  val: boolean | "indeterminate"
) => {
  if (!state.value.selectdPermissions) {
    state.value.selectdPermissions = [];
  }

  const validIds = ids.filter(Boolean);
  if (val === true) {
    const merged = new Set([...state.value.selectdPermissions, ...validIds]);
    state.value.selectdPermissions = Array.from(merged);
  } else {
    const removeSet = new Set(validIds);
    state.value.selectdPermissions = state.value.selectdPermissions.filter(
      id => !removeSet.has(id)
    );
  }
};

const getGroupCheckState = (ids: string[]): boolean | "indeterminate" => {
  const validIds = ids.filter(Boolean);
  if (validIds.length === 0 || !state.value.selectdPermissions?.length) {
    return false;
  }
  const selectedSet = new Set(state.value.selectdPermissions);
  const selectedCount = validIds.filter(id => selectedSet.has(id)).length;
  if (selectedCount === 0) return false;
  if (selectedCount === validIds.length) return true;
  return "indeterminate";
};

const toggleModuleExpand = (moduleName: string) => {
  expandedModules.value[moduleName] = !expandedModules.value[moduleName];
};

const selectAllState = computed<boolean | "indeterminate">(() => {
  if (!permissions.value || permissions.value.length === 0) return false;
  const allIds = permissions.value.map(getPermId).filter(Boolean);
  return getGroupCheckState(allIds);
});

const toggleSelectAll = (val: boolean | "indeterminate") => {
  if (val === true && permissions.value) {
    state.value.selectdPermissions = permissions.value
      .map(getPermId)
      .filter(Boolean);
  } else {
    state.value.selectdPermissions = [];
  }
};
</script>
<template>
  <BaseDashboardPanel id="app-role-crud-index" :title="$t('model.appRole.table')">
    <BaseForm
      v-model="state"
      :zod-schema="schema"
      :edit-mode="isEditMode"
      :crud-action="crudAction"
      :loading="loading"
      :crud-name="crudName"
      icon="lucide:users-round"
      :title="$t('model.appRole.table')"
      class="max-w-[1020px]"
      @on-back="onBack"
      @on-edit-enable="onEnableEditForm"
      @on-submit="onSubmit"
      @on-delete="onDelete"
    >
      <template v-if="state.selectdPermissions" #field-selectdPermissions>
        <SkeletonCard
          v-if="pending"
          :items="3"
          containerclass="md:grid-cols-3"
        />
        <div v-else class="mt-8 space-y-6">
          <div
            class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
          >
            <div class="flex flex-wrap items-center gap-4 sm:gap-6">
              <h2 class="text-xl font-bold">
                {{ $t("base.setPermissions") }}
              </h2>
              <UCheckbox
                :model-value="selectAllState"
                :label="$t('base.selectAll')"
                :disabled="!isEditMode || !permissions || permissions.length === 0"
                size="lg"
                @update:model-value="toggleSelectAll"
              />
              <UBadge
                v-if="permissions?.length"
                color="neutral"
                variant="subtle"
              >
                {{ state.selectdPermissions.length }} / {{ permissions.length }}
              </UBadge>
            </div>

            <UInput
              v-model="searchQuery"
              icon="lucide:search"
              :placeholder="$t('base.searchModuleOrPermission')"
              :disabled="false"
              class="w-full sm:w-72"
              clearable
            />
          </div>

          <!-- 1. CRUD Matrix: 1 module per row -->
          <div
            v-if="crudRows.length > 0"
            class="rounded-lg border border-default bg-default overflow-hidden"
          >
            <div
              class="flex items-center justify-between px-4 py-3 bg-elevated/60 border-b border-default"
            >
              <div class="flex items-center gap-3">
                <UCheckbox
                  :model-value="
                    getGroupCheckState(crudRows.flatMap(r => r.allIds))
                  "
                  :disabled="!isEditMode"
                  size="md"
                  @update:model-value="
                    val => toggleManyPermissions(
                      crudRows.flatMap(r => r.allIds),
                      val
                    )
                  "
                />
                <span class="font-semibold text-base">
                  {{ $t("base.permissionCrudTitle") }}
                </span>
                <UBadge color="primary" variant="subtle" size="sm">
                  {{ crudRows.length }}
                </UBadge>
              </div>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full min-w-[640px] border-collapse">
                <thead>
                  <tr class="border-b border-default bg-elevated/30 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th class="text-left px-4 py-2.5 w-[35%]">
                      {{ $t("base.permissionModule") }}
                    </th>
                    <th
                      v-for="col in CRUD_COLUMNS"
                      :key="col.key"
                      class="text-center px-3 py-2.5 w-[13%]"
                    >
                      {{ $t(col.labelKey) }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <template v-for="row in crudRows" :key="row.module">
                    <tr class="hover:bg-elevated/30 transition-colors">
                      <td class="px-4 py-3 align-middle">
                        <div class="flex items-start gap-3">
                          <UCheckbox
                            :model-value="getGroupCheckState(row.allIds)"
                            :disabled="!isEditMode || row.allIds.length === 0"
                            size="md"
                            class="mt-0.5"
                            @update:model-value="
                              val => toggleManyPermissions(row.allIds, val)
                            "
                          />
                          <div class="min-w-0">
                            <div class="font-semibold capitalize text-highlighted">
                              {{ getModuleLabel(row.module) }}
                            </div>
                            <div class="text-xs text-muted font-mono">
                              {{ row.module }}
                            </div>
                            <button
                              v-if="row.extras.length > 0"
                              type="button"
                              class="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline cursor-pointer"
                              @click="toggleModuleExpand(row.module)"
                            >
                              <span>
                                {{
                                  $t("base.permissionExtraCount", {
                                    count: row.extras.length
                                  })
                                }}
                              </span>
                              <UIcon
                                :name="
                                  expandedModules[row.module]
                                    ? 'lucide:chevron-up'
                                    : 'lucide:chevron-down'
                                "
                                class="size-3.5"
                              />
                            </button>
                          </div>
                        </div>
                      </td>

                      <td
                        v-for="col in CRUD_COLUMNS"
                        :key="col.key"
                        class="px-3 py-3 text-center align-middle"
                      >
                        <div
                          v-if="row.actions[col.key]"
                          class="inline-flex justify-center"
                        >
                          <UTooltip
                            :text="
                              row.actions[col.key]!.description
                                ? `${row.actions[col.key]!.code} — ${row.actions[col.key]!.description}`
                                : row.actions[col.key]!.code
                            "
                          >
                            <USwitch
                              :model-value="
                                isPermSelected(row.actions[col.key]!)
                              "
                              :color="col.color"
                              :disabled="!isEditMode"
                              size="md"
                              @update:model-value="
                                val => togglePermission(
                                  getPermId(row.actions[col.key]!),
                                  val === true
                                )
                              "
                            />
                          </UTooltip>
                        </div>
                        <span v-else class="text-xs text-muted/60">-</span>
                      </td>
                    </tr>

                    <tr
                      v-if="
                        row.extras.length > 0 && expandedModules[row.module]
                      "
                      class="bg-elevated/20"
                    >
                      <td :colspan="CRUD_COLUMNS.length + 1" class="px-4 py-3 pl-11">
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          <div
                            v-for="extra in row.extras"
                            :key="getPermId(extra)"
                            class="flex items-center justify-between gap-3 rounded-md border border-default bg-default px-3 py-2"
                          >
                            <div class="min-w-0">
                              <div class="text-sm font-medium truncate">
                                {{ extra.code }}
                              </div>
                              <div
                                v-if="extra.description"
                                class="text-xs text-muted truncate"
                              >
                                {{ extra.description }}
                              </div>
                            </div>
                            <USwitch
                              :model-value="isPermSelected(extra)"
                              :disabled="!isEditMode"
                              size="sm"
                              @update:model-value="
                                val => togglePermission(
                                  getPermId(extra),
                                  val === true
                                )
                              "
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>

          <!-- 2. Non-CRUD Sections: REPORT -> FEATURE -> OTHER -->
          <div
            v-for="group in nonCrudGroups"
            :key="group.type"
            class="rounded-lg border border-default bg-default overflow-hidden"
          >
            <div
              class="flex items-center justify-between px-4 py-3 bg-elevated/60 border-b border-default"
            >
              <div class="flex items-center gap-3">
                <UCheckbox
                  :model-value="getGroupCheckState(group.ids)"
                  :disabled="!isEditMode"
                  size="md"
                  @update:model-value="
                    val => toggleManyPermissions(group.ids, val)
                  "
                />
                <span class="font-semibold text-base">
                  {{ $t(group.labelKey) }}
                </span>
                <UBadge color="neutral" variant="subtle" size="sm">
                  {{ group.items.length }}
                </UBadge>
              </div>
              <span class="text-xs font-mono text-muted">
                {{ group.type }}
              </span>
            </div>

            <div class="divide-y divide-default">
              <div
                v-for="perm in group.items"
                :key="getPermId(perm)"
                class="flex items-center justify-between gap-4 px-4 py-3 hover:bg-elevated/30 transition-colors"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-medium text-sm text-highlighted">
                      {{ perm.code }}
                    </span>
                    <UBadge
                      v-if="perm.module"
                      color="neutral"
                      variant="outline"
                      size="xs"
                    >
                      {{ perm.module }}
                    </UBadge>
                  </div>
                  <p v-if="perm.description" class="text-xs text-muted mt-0.5">
                    {{ perm.description }}
                  </p>
                </div>

                <USwitch
                  :model-value="isPermSelected(perm)"
                  :disabled="!isEditMode"
                  size="md"
                  @update:model-value="
                    val => togglePermission(getPermId(perm), val === true)
                  "
                />
              </div>
            </div>
          </div>

          <UEmpty
            v-if="crudRows.length === 0 && nonCrudGroups.length === 0"
            :title="$t('permissionNotFound')"
            icon="lucide:user-key"
            variant="soft"
          />
        </div>
      </template>
    </BaseForm>
  </BaseDashboardPanel>
</template>
