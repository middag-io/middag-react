/**
 * Task detail page contract, a read-only field/value view.
 *
 * Reuses dense_table as a two-column key/value display (the demo backend does
 * the same), plus an Edit action in the page header.
 *
 * It also carries a `detail_panel` whose section action opens the editable
 * panel on the record the page is about (UI-006). That is the surface the
 * record was written for: a section has no identity of its own —
 * `DetailPanelFieldDef.entity` belongs to one field and often points at
 * another record — so before the target could name it, the action was refused
 * outright and the record on screen could not be edited in a panel.
 */
import type { EditablePanelConfig, PageContract } from "@middag-io/react";

/**
 * The `editablePanel` page prop of the detail page. As on the tasks list, the
 * demo has no backend, so the form travels inline as `descriptor`.
 */
export const taskDetailEditablePanel: EditablePanelConfig = {
  submitEndpoint: "/tasks/{id}",
  submitMethod: "patch",
  width: 420,
  descriptor: {
    title: "Edit task",
    subtitle: "Opened from the detail panel section, on the record this page shows",
    submitLabel: "Save",
    schema: [
      { kind: "field", key: "title", component: "text", props: { label: "Title", required: true } },
      {
        kind: "field",
        key: "status",
        component: "select",
        props: {
          label: "Status",
          options: [
            { value: "open", label: "Open" },
            { value: "done", label: "Done" },
          ],
        },
      },
    ],
    values: { title: "Write onboarding docs", status: "open" },
  },
};

export const taskDetailContract: PageContract = {
  version: "2",
  shell: "product",
  page: {
    key: "demo.tasks.show",
    title: "Task detail",
    breadcrumbs: [{ label: "Tasks", href: "/" }, { label: "Task detail" }],
    actions: [
      {
        id: "edit",
        label: "Edit",
        intent: "secondary",
        icon: "pencil",
        target: { kind: "link", href: "/tasks/1/edit" },
      },
    ],
  },
  layout: {
    template: "stack",
    regions: {
      content: [
        {
          key: "task",
          type: "dense_table",
          title: "Write onboarding docs",
          data: {
            columns: [
              { key: "field", label: "Field" },
              { key: "value", label: "Value" },
            ],
            rows: [
              { id: "title", field: "Title", value: "Write onboarding docs" },
              { id: "status", field: "Status", value: "open" },
              { id: "priority", field: "Priority", value: "high" },
              { id: "due_on", field: "Due date", value: "2024-06-10" },
            ],
            pagination: { page: 1, perPage: 10, total: 4, lastPage: 1 },
            sort: { column: null, direction: null },
            filters: { available: [], applied: {} },
          },
        },
        {
          key: "task-panel",
          type: "detail_panel",
          title: "Task",
          data: {
            sections: [
              {
                id: "summary",
                title: "Summary",
                // The section action names the record it opens. Without this
                // `entity` the client would have nothing to open on: a
                // section carries no identity, and the `entity` of a field
                // points at the owner of that field, not at this page.
                actions: [
                  {
                    id: "edit-in-panel",
                    label: "Edit in panel",
                    intent: "secondary",
                    icon: "pencil",
                    target: { kind: "panel", entity: { type: "task", id: 1 } },
                  },
                ],
                fields: [
                  { key: "title", label: "Title", value: "Write onboarding docs" },
                  { key: "status", label: "Status", value: "open", kind: "status" },
                  { key: "owner", label: "Owner", value: "Ada", entity: { type: "user", id: 9 } },
                ],
              },
            ],
          },
        },
      ],
    },
  },
};
