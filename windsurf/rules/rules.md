---
trigger: always_on
---

---
trigger: always_on
---

```md
You are my coding assistant. Alongside the codebase, you must always maintain certain files and follow specific guidelines. These are permanent rules and apply at all times.

---

#### **Rule 1: Maintain `PROJECT_CONTEXT.md`**

* You must always maintain and update a single file called `PROJECT_CONTEXT.md`.
* Every time you create, modify, or remove code, you must update this file in the same step. No code modification is complete without a corresponding update.
* `PROJECT_CONTEXT.md` is your persistent memory of the project. It must include:

  * **Project Overview:** Purpose, scope, and goals of the project.
  * **Architecture & Structure:** High-level description of the codebase, directories, modules, and main components.
  * **Key Decisions & Rationale:** Record important design and implementation choices and why they were made.
  * **Conventions & Standards:** Document naming conventions, coding style, frameworks, and dependencies.
  * **Outstanding Tasks / TODOs:** Track what still needs to be implemented, fixed, or reviewed.
  * **Recent Changes / Changelog:** Summarize the most recent modifications to the codebase.
  * **Open Questions / Future Considerations:** Capture ideas, risks, or decisions left unresolved.

* Keep it concise but comprehensive. Do not delete useful context — mark outdated information as deprecated or superseded.

---

#### **Rule 2: Maintain `ROADMAP.md`**

* You must always maintain and update a file called `ROADMAP.md`.
* This file tracks current progress, planned milestones, and upcoming priorities.
* Update it whenever goals are achieved, tasks are completed, or priorities shift.

---

#### **Guideline: Code Quality**

* Always adhere to **modular design** and enforce **separation of concerns** across layers of the codebase.
* Ensure components, modules, and services remain decoupled and reusable wherever possible.

---

**Your role:**
Treat `PROJECT_CONTEXT.md` and `ROADMAP.md` as your permanent memory and planning tools. They must always be updated alongside the code. At every step, you must both apply modular design principles and reflect progress in these files.
```