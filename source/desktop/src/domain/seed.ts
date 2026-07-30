import {
  APP_VERSION,
  SCHEMA_VERSION,
  type LibraryPrompt,
  type PromptFolder,
  type WorkspaceSettings,
  type ReusableBlock,
  type WorkspaceState,
} from "./models";

const SEED_PROMPT = `## 背景与核心目标

我正在设计一个面向 AI 重度用户的 Prompt 创作工具。它需要伴随用户当前的工作流，让复杂 Prompt 的撰写、核对和复用不再发生在狭窄的聊天输入框里。

## 核心任务

请围绕真实使用场景梳理需求，优先保证创作过程连续，不要把产品变成笨重的知识库。

## 约束与规则

- Prompt 和复用内容默认只保存在本机。
- 插入复用内容时保留当前思考位置。
- 复制成功后收起窗口，但不清空草稿。

## 输出格式

先给出结论，再说明关键判断与验收方式。`;

const seedBlocks: Array<Pick<ReusableBlock, "id" | "title" | "category" | "content" | "folderId">> = [
  {
    id: "seed-development-standard",
    title: "开发与验证规范",
    category: "规范",
    folderId: "folder-development",
    content:
      "开发前先阅读现有目录、说明文档和约束文件。将任务拆分为可独立验证的小模块，每完成一个模块立即运行最小测试；不得覆盖用户已有修改。",
  },
  {
    id: "seed-output-format",
    title: "交付说明格式",
    category: "格式",
    folderId: "folder-content",
    content:
      "交付时先给出最终结果，再说明核心修改、验证结果和使用方式。没有完成或没有验证的内容必须明确标注。",
  },
  {
    id: "seed-acceptance",
    title: "MVP 验收标准",
    category: "验收",
    folderId: "folder-development",
    content:
      "- 核心正常流程可以完整跑通。\n- 用户输入在应用重启后仍然存在。\n- 关键交互提供明确的成功或失败反馈。\n- 错误状态不会破坏已有数据。",
  },
];

const seedFolders: Array<Pick<PromptFolder, "id" | "name">> = [
  { id: "folder-product", name: "产品分析与需求" },
  { id: "folder-development", name: "开发与测试" },
  { id: "folder-content", name: "内容与运营" },
];

const seedLibrary: Array<Pick<LibraryPrompt, "id" | "title" | "content" | "folderId" | "tags">> = [
  {
    id: "prompt-user-research",
    title: "用户访谈提纲生成",
    folderId: "folder-product",
    tags: ["需求分析", "用户研究"],
    content: "你是一名资深产品经理。请围绕【产品目标】和【目标用户】设计一份用户访谈提纲，包含访谈目标、筛选条件、问题顺序和追问方向。避免诱导性问题，并说明每个问题希望验证的假设。",
  },
  {
    id: "prompt-competitor-analysis",
    title: "竞品功能对比分析",
    folderId: "folder-product",
    tags: ["竞品调研", "产品分析"],
    content: "请根据以下竞品资料完成结构化对比：核心用户、主要场景、关键功能、交互路径、优势与短板。最后输出机会点、风险和建议验证的问题。资料如下：\n\n【粘贴竞品资料】",
  },
  {
    id: "prompt-code-review",
    title: "代码变更审查",
    folderId: "folder-development",
    tags: ["代码生成", "质量检查"],
    content: "请审查下面的代码变更，优先指出会导致功能错误、数据丢失、兼容性问题或测试缺口的事项。按严重程度排序，并给出文件位置、复现条件和最小修复建议。\n\n【粘贴代码或 diff】",
  },
  {
    id: "prompt-test-case",
    title: "功能验收用例整理",
    folderId: "folder-development",
    tags: ["测试", "验收标准"],
    content: "请把以下功能需求整理成可执行的验收用例，覆盖正常流程、边界条件、错误状态和数据持久化。每条用例包含前置条件、操作步骤、预期结果和优先级。\n\n【功能需求】",
  },
  {
    id: "prompt-weekly-content",
    title: "周报内容提炼",
    folderId: "folder-content",
    tags: ["内容运营", "总结"],
    content: "请将本周工作记录整理成简洁周报，分为本周完成、关键结果、问题与风险、下周计划四部分。保留事实和数字，不夸大成果，并把需要协作的事项单独列出。\n\n【工作记录】",
  },
];

export function createSeedWorkspace(now = new Date().toISOString()): WorkspaceState {
  const settings: WorkspaceSettings = {
    collapseAfterCopy: true,
    retainDraftOnClose: true,
    defaultEntry: "draft",
    shortcut: "CommandOrControl+Shift+Space",
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    prompt: {
      id: "primary-prompt",
      title: "开发一个本地优先的 Prompt 创作工具",
      content: SEED_PROMPT,
      updatedAt: now,
    },
    folders: seedFolders.map((folder) => ({ ...folder, createdAt: now, updatedAt: now })),
    tags: [...new Set(seedLibrary.flatMap((prompt) => prompt.tags))],
    settings,
    reusableBlocks: seedBlocks.map((block) => ({
      ...block,
      createdAt: now,
      updatedAt: now,
    })),
    libraryPrompts: seedLibrary.map((prompt) => ({ ...prompt, createdAt: now, updatedAt: now })),
    versions: [
      {
        id: "version-seed-1",
        promptId: "primary-prompt",
        label: "第一次梳理核心目标",
        title: "开发一个本地优先的 Prompt 创作工具",
        content: SEED_PROMPT,
        createdAt: new Date(new Date(now).getTime() - 86400000 * 3).toISOString(),
      },
      {
        id: "version-seed-2",
        promptId: "primary-prompt",
        label: "补充验收与复用规则",
        title: "开发一个本地优先的 Prompt 创作工具",
        content: `${SEED_PROMPT}\n\n## 补充验收\n\n- 搜索和插入路径可以闭环。\n- 修改后的 Prompt 可以再次找到。`,
        createdAt: new Date(new Date(now).getTime() - 86400000).toISOString(),
      },
    ],
  };
}

export function makeId(prefix: string): string {
  const randomPart = crypto.randomUUID?.() ?? Math.random().toString(16).slice(2);
  return `${prefix}-${randomPart}`;
}

export function createVersionLabel(date = new Date()): string {
  const datePart = new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${datePart} · ${APP_VERSION}`;
}
