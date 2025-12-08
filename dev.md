### **备忘录 (Project Memo)**

**项目名称:** 动态角色调用系统 (Dynamic Character Invocation System)

**核心目标:** 允许用户在聊天中通过特定命令，临时将对话焦点切换给任意NPC角色，并让该NPC根据当前的上下文进行回应。

**技术共识:**

1.  **触发方式:**
    *   **初期实现 (MVP):** 用户手动输入 `@角色名{用户要说的话}` 来主动触发。
    *   **后期规划:** 实现 `@` 自动补全列表，以及由LLM驱动的被动触发。

2.  **核心机制:**
    *   **单次生成原则:** 严格避免“总结再生成”的二次LLM调用模式。
    *   **插件内构建上下文:** 在插件代码中，动态地、智能地构建一个包含完整上下文的Prompt。
    *   **执行命令:** 使用SillyTavern的 `/genraw instruction="..." | /sendas name="..."` 命令管道，一次性完成生成和发送。

3.  **关键数据字段路径:**
    *   **角色唯一标识:** `character.name` (用于匹配 `@角色名`)。
    *   **NPC的System Prompt构建:** `character.data.system_prompt` + `character.data.description`。
    *   **角色归属关系 (`belongs`):`character.data.extensions.creation.belongs` (用于后期自动列表功能)。

4.  **上下文Prompt结构:**
    *   **System Prompt部分:** 由目标NPC的 `system_prompt` 和 `description` 组成。
    *   **场景信息部分:**
        *   **出场人物简介 (Dramatis Personae):** 扫描近期对话，列出所有参与者及其简介。
        *   **最近对话历史 (Recent Dialogue):** 截取最近的N条对话记录。
    *   **任务指令部分:** 明确指示LLM要扮演谁，并对用户的最新发言作出回应。

---

### **开发路线图 (TODO List)**

我们将分阶段进行，确保每一步都稳固可靠。

**第一阶段：实现核心触发与回应逻辑 (MVP)**

*   **✅ 步骤 1.1: 实现基础命令拦截**
    *   在 `generate_interceptor` 中，添加正则表达式 `^@(.*?)\{(.*?)\}` 来匹配命令。
    *   如果匹配成功，提取 `角色名` 和 `用户的话`。
    *   调用 `abort(true)` 阻止SillyTavern的默认流程。
    *   **目标:** 验证命令能被正确捕获。

*   **✅ 步骤 1.2: 构建并执行基础Prompt**
    *   根据提取的 `角色名`，在 `characters` 数组中找到对应的角色对象。
    *   **简化版Prompt:** 暂时只使用 `character.data.system_prompt` + `character.data.description` 和 `用户的话` 组成一个最简单的指令。
    *   调用 `executeSlashCommandsWithOptions` 执行 `/genraw instruction="..." | /sendas name="..."`。
    *   **目标:** 验证最基本的回应流程可以跑通。

**第二阶段：丰富上下文构建**

*   **✅ 步骤 2.1: 添加“最近对话历史”**
    *   修改Prompt构建逻辑，加入最近10-15条的聊天记录["charname:'message'","username:'message'", ...]，使其了解对话的来龙去脉。
    *   **目标:** 让NPC的回复能衔接上下文。

*   **✅ 步骤 2.2: 添加“出场人物简介”**
    *   进一步增强Prompt构建逻辑，扫描近期对话，提取所有出场角色，并将他们的简介（`character.data.description`）加入到Prompt中。
    *   **目标:** 让NPC知道场景中有哪些人，从而做出更具互动性的回应。

**第三阶段：用户体验优化 (UI功能)**

*   **✅ 步骤 3.1: 实现 `@` 自动搜索**
    *   为聊天输入框添加 `input` 事件监听。
    *   当检测到用户输入 `@` 时，触发搜索函数。
    *   搜索函数遍历 `characters`，根据 `character.data.extensions.creation.belongs` 属性，筛选出符合条件的角色列表。

*   **✅ 步骤 3.2: 实现自动补全UI**
    *   在输入框附近动态创建一个浮动 `div`，展示搜索到的角色列表。
    *   点击列表中的角色，自动将 `@角色名{}` 填入输入框，并把光标定位到 `{}` 中间。
    *   **✅ 键盘导航:** 实现通过键盘上下箭头选择列表项，回车键确认选择的功能。

**第四阶段：探索高级功能 (未来规划)**

*   **✅ 步骤 4.1: 实现LLM被动触发**
    *   监听 `event_types.MESSAGE_RECEIVED` 事件。
    *   在监听器中，检查LLM的回复是否包含 `@角色名#转移对话权` 指令。
    *   实现防无限循环机制，并调用核心回应逻辑。