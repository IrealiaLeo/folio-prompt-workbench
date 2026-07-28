import {
  APP_VERSION,
  SCHEMA_VERSION,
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

const seedBlocks: Array<Pick<ReusableBlock, "id" | "title" | "category" | "content">> = [
  {
    id: "seed-development-standard",
    title: "开发与验证规范",
    category: "规范",
    content:
      "开发前先阅读现有目录、说明文档和约束文件。将任务拆分为可独立验证的小模块，每完成一个模块立即运行最小测试；不得覆盖用户已有修改。",
  },
  {
    id: "seed-output-format",
    title: "交付说明格式",
    category: "格式",
    content:
      "交付时先给出最终结果，再说明核心修改、验证结果和使用方式。没有完成或没有验证的内容必须明确标注。",
  },
  {
    id: "seed-acceptance",
    title: "MVP 验收标准",
    category: "验收",
    content:
      "- 核心正常流程可以完整跑通。\n- 用户输入在应用重启后仍然存在。\n- 关键交互提供明确的成功或失败反馈。\n- 错误状态不会破坏已有数据。",
  },
];

export function createSeedWorkspace(now = new Date().toISOString()): WorkspaceState {
  return {
    schemaVersion: SCHEMA_VERSION,
    prompt: {
      id: "primary-prompt",
      title: "开发一个本地优先的 Prompt 创作工具",
      content: SEED_PROMPT,
      updatedAt: now,
    },
    reusableBlocks: seedBlocks.map((block) => ({
      ...block,
      createdAt: now,
      updatedAt: now,
    })),
    versions: [],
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
