/**
 * Tasks list page contract, the dashboard after login.
 *
 * Demonstrates two free blocks plus row-level actions:
 *   - metric_card (task count)
 *   - dense_table (rows, rowHref for navigation, rowActions for edit/delete)
 *   - a `panel` row action that opens the editable panel the shell mounts
 *     from the `editablePanel` page prop ({@link tasksEditablePanel})
 */
import type { EditablePanelConfig, PageContract } from "@middag-io/react";

/**
 * The `editablePanel` page prop of the tasks page. A real backend sends
 * `endpoint`, and the panel loads the form from it; the demo has no backend,
 * so it passes the form inline as `descriptor`.
 */
export const tasksEditablePanel: EditablePanelConfig = {
  submitEndpoint: "/tasks/{id}",
  submitMethod: "patch",
  width: 420,
  descriptor: {
    title: "Quick edit",
    submitLabel: "Save",
    schema: [
      { kind: "field", key: "title", component: "text", props: { label: "Title", required: true } },
      {
        kind: "field",
        key: "priority",
        component: "select",
        props: {
          label: "Priority",
          options: [
            { value: "high", label: "High" },
            { value: "normal", label: "Normal" },
            { value: "low", label: "Low" },
          ],
        },
      },
    ],
    values: { title: "", priority: "normal" },
  },
};

export const tasksContract: PageContract = {
  version: "2",
  shell: "product",
  page: {
    key: "demo.tasks",
    title: "Tasks",
    subtitle: "A contract-driven CRUD, mirroring the middag-php-demo-standalone backend.",
    actions: [
      {
        id: "new",
        label: "New task",
        intent: "primary",
        icon: "plus",
        target: { kind: "link", href: "/tasks/new" },
      },
    ],
  },
  layout: {
    template: "stack",
    regions: {
      content: [
        {
          key: "task_count",
          type: "metric_card",
          data: { label: "Tasks", value: 3, icon: "list-check" },
        },
        {
          key: "shortcuts",
          type: "action_grid",
          title: "Shortcuts",
          // The third surface an action is drawn on, after the page header and
          // a table row. Every href here was resolved by the host while it
          // built the page: the wire carries a URL, never a route name.
          data: {
            items: [
              {
                id: "new_task",
                label: "New task",
                title: "New task",
                description: "Open the blank task form.",
                intent: "primary",
                icon: "plus",
                target: { kind: "link", href: "/tasks/new" },
              },
              {
                id: "first_task",
                label: "Open the first task",
                title: "Open the first task",
                description: "Go to the task the host resolved a URL for.",
                intent: "secondary",
                icon: "arrow-right",
                target: { kind: "link", href: "/tasks/1" },
              },
            ],
          },
        },
        {
          key: "tasks",
          type: "dense_table",
          title: "All tasks",
          data: {
            columns: [
              { key: "title", label: "Title" },
              { key: "status", label: "Status", variant: "badge" },
              { key: "priority", label: "Priority" },
              { key: "created", label: "Created", variant: "timestamp" },
              { key: "due", label: "Due", format: "date", formatOptions: { dateStyle: "medium" } },
              {
                key: "estimate",
                label: "Estimate",
                format: "currency",
                formatOptions: { currency: "BRL", decimals: 2 },
              },
            ],
            rows: [
              {
                id: 1,
                edit_url: "/tasks/1/edit",
                due: "2024-06-14",
                estimate: 1200,
                title: "Write onboarding docs",
                status: "open",
                priority: "high",
                created: "2024-05-30",
              },
              {
                id: 2,
                edit_url: "/tasks/2/edit",
                due: "2024-06-07",
                estimate: 350.5,
                title: "Review pull request",
                status: "open",
                priority: "normal",
                created: "2024-05-29",
              },
              {
                // No edit_url on purpose: the row has nowhere to send the
                // reader, so the edit action draws disabled.
                id: 3,
                due: "2024-06-01",
                estimate: 0,
                title: "Ship the release",
                status: "done",
                priority: "low",
                created: "2024-05-28",
              },
            ],
            pagination: { page: 1, perPage: 10, total: 3, lastPage: 1 },
            sort: { column: "created", direction: "desc" },
            filters: { available: [], applied: {} },
            rowHref: "/tasks/{id}",
            rowActions: [
              {
                id: "edit",
                label: "Edit",
                intent: "secondary",
                icon: "pencil",
                // The host resolved the route per row and put the URL on the
                // row; the action points at that field. A row without it
                // draws the action disabled.
                target: { kind: "link", href: "{edit_url}" },
              },
              {
                id: "quick_edit",
                label: "Quick edit",
                intent: "secondary",
                icon: "edit",
                target: { kind: "panel" },
              },
              {
                id: "delete",
                label: "Delete",
                intent: "danger",
                icon: "trash",
                target: { kind: "request", endpoint: "/tasks/{id}", method: "delete" },
                confirmation: {
                  title: "Delete task",
                  message: "Remove this task? This cannot be undone.",
                  intent: "danger",
                  confirmLabel: "Delete",
                  cancelLabel: "Cancel",
                },
              },
            ],
          },
        },
      ],
    },
  },
};
