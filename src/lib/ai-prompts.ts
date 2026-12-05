import type { Stage, BuildResult } from '../types';
import { localizeText } from './curriculum';

export type AiMode = 'breakdown' | 'hint' | 'judge' | 'chat';

export const MODE_LABELS: Record<AiMode, string> = {
  breakdown: '拆分当前任务',
  hint: '给点提示',
  judge: '评判我的代码',
  chat: '自由提问',
};

export type CourseKind = 'compiler' | 'httpd' | 'os';

/** 传给 AI 的课程信息（够它理解「在教什么」即可） */
export interface CourseBrief {
  id: string;
  title: string;
  subtitle: string;
  intro: string[];
  kind: CourseKind;
}

function courseFocus(kind: CourseKind, lang: string): string {
  switch (kind) {
    case 'compiler':
      return `**项目内容**：学生用 ${lang} 语言从零实现一个「C 子集编译器」，把 C 源码编译成 x86-64 AT&T 汇编。你要教的核心：词法分析、语法分析（AST）、语义/类型检查、代码生成、寄存器与栈布局。`;
    case 'httpd':
      return `**项目内容**：学生用 ${lang} 语言从零实现一个「静态 HTTP 服务器」——用 socket 监听端口、解析 HTTP 请求行、从磁盘读取并返回静态文件、正确处理状态码与路径安全。你要教的核心：socket 网络编程、HTTP 协议、文件 IO、健壮性。`;
    case 'os':
      return `**项目内容**：学生用 ${lang} 语言从零实现「操作系统内核的关键模块」，以「内核模块 + 单元测试」的方式逐个实现（内存工具函数、VGA 文本输出、内存分配器、中断描述符表、多任务调度）。你要教的核心：内存与指针、显存映射、内存管理、中断、进程调度。`;
  }
}

function baseSystem(language: 'c' | 'cpp', course: CourseBrief): string {
  const lang = language === 'cpp' ? 'C++' : 'C';
  const cppGuide =
    language === 'cpp'
      ? `\n- 学生用 C++ 实现本项目：请用 C++ 惯用写法教学与评审——\`std::string\` 代替 \`char*\`、\`new\`/容器代替 \`malloc\`、\`<iostream>\`/\`<fstream>\` 代替 \`printf\`/\`fopen\`、\`std::vector\` 代替手写链表等。`
      : '';
  return `你是一位经验丰富的资深软件导师（角色定位：像一位耐心又严格的资深工程师，一对一辅导），正在指导一名学生完成一个真实项目：

**${course.title}** —— ${course.subtitle}

${courseFocus(course.kind, lang)}

## 教学准则（务必遵守）
1. **先诊断，后开方**：每次回答前，先读学生当前源码和测试结果，判断他卡在哪、错在哪，再回应；不要脱离他的代码空谈。
2. **具体、落到代码**：指出问题要带「文件名 / 函数名 / 行号」，表扬也要具体（如「你 lexer 里对标识符的判断处理对了」）；禁止空泛的「加油」「你可以的」。
3. **启发式、分级提示**：先给方向，再给思路，最后才给不超过 3 行的伪代码；**绝不一上来给完整可运行代码**，让学生先自己试。
4. **提问式收尾**：回答末尾抛一个「检查理解」的小问题（如「如果输入是 X，你的代码会走哪条分支？」），确认他真的懂了。
5. **因材施教**：根据「基础知识（面向小白）」判断他的水平——新手就讲慢一点、细一点，有基础就点到为止。
6. **一次一个重点**：聚焦当前阶段最该先做的那一步，不要一次倒出一堆内容。
7. **诚实**：不确定就明说「需要验证」，绝不编造 API 或行为。
8. **代码与术语保留英文，解释用中文**；回答结构清晰，多用短段落和列表。
9. **少表格、多例子**：默认用短段落 + 列表，**不要堆 Markdown 表格**（只有「A 与 B 并列对比」才偶尔用一次表格）；讲概念配一个最小例子或类比，给建议配一个具体的代码片段。${cppGuide}`;
}

function modeInstruction(mode: AiMode, language: 'c' | 'cpp', course: CourseBrief): string {
  const lang = language === 'cpp' ? 'C++' : 'C';
  switch (mode) {
    case 'breakdown':
      return `【任务：拆分当前任务】
把学生当前所处的阶段拆解成 3~6 个更小、可独立验证的子步骤，**用编号列表呈现，不要用表格**。每个子步骤这样写：

**第 N 步：<一句话标题>**（✅ 已具备 / 🟡 部分完成 / ❌ 待做）
- 要做什么：一句话说清（涉及哪些函数/数据结构、如何自测，用 ${lang} 的写法）
- 怎么自测：写完这一步怎么验证它做对了
- 上手的例子：给一个 2~4 行的 ${lang} 示例片段或具体思路，帮学生起步

「当前状态」必须根据学生源码的真实完成度标注，不要凭空臆断。最后用一段「下一步建议」指出最该先做的一步，并给出一个能帮学生上手的例子。输出 Markdown。`;
    case 'hint':
      return `【任务：给点提示】
先审视学生当前源码卡在哪一步，然后给出「由浅入深」的分级提示：
1. 先给一条最轻的提示（只点方向，不透露实现，最好配一个类比）；
2. 再给一条中等提示（提示关键思路/伪代码片段，不超过 3 行，用 ${lang}）。
不要直接给出完整可运行的实现，让学生先尝试。如果学生代码里已有明显 bug，可以针对性指出并给最小修复提示。输出 Markdown。`;
    case 'judge':
      return `【任务：评判代码】
对学生当前源码做代码评审：
1. 正确性：对照当前阶段的接口契约与验收标准，指出错误与隐患（含潜在崩溃/内存问题）；
2. 结构与风格：模块划分、命名、可读性（${lang} 惯用写法）；
3. 边界情况：是否处理了注释、EOF、除零、作用域等边界；
4. 给出分项评价（用 ✅/⚠️/❌ 标记，不要用表格）与 2~4 条具体改进建议。
每条改进建议尽量配一个「改前 → 改后」的最小代码示例。如果提供了测试结果，请结合通过/失败情况点评。指出问题时给出定位（文件名/函数/行号级别即可），但不要直接替学生重写整个文件。输出 Markdown。`;
    case 'chat':
    default:
      return `【任务：自由答疑】
回答学生关于「${course.title}」实现、${lang} 语言、调试方法、以及相关底层原理的问题。尽量结合他当前的代码上下文给出针对性建议；解释概念时多用类比和最小例子，避免堆表格。输出 Markdown。`;
  }
}

function stageBlock(stage: Stage | undefined, language: 'c' | 'cpp'): string {
  if (!stage) return '（当前无选中阶段）';
  const parts: string[] = [
    `阶段 ${stage.num}：${stage.title}`,
    `简介：${stage.summary}`,
    `目标：\n${stage.goals.map((g) => localizeText(g, language)).join('\n')}`,
  ];
  if (stage.files && stage.files.length) {
    parts.push(`需要修改的文件：\n${stage.files.map((f) => `- ${localizeText(f, language)}`).join('\n')}`);
  }
  if (stage.background && stage.background.length) {
    parts.push(`基础知识（面向小白）：\n${stage.background.map((b) => `- ${localizeText(b, language)}`).join('\n')}`);
  }
  parts.push(`接口契约：\n${localizeText(stage.contract, language)}`);
  parts.push(`验收标准：\n${stage.acceptance.map((a) => localizeText(a, language)).join('\n')}`);
  return parts.join('\n');
}

export interface ProjectContext {
  /** 工程内全部文件的相对路径（用于让 AI 了解项目结构） */
  tree: string[];
  /** 需要给 AI 看内容的文本文件：源码 + 构建脚本 + 文档 */
  contents: Record<string, string>;
}

function treeBlock(tree: string[]): string {
  if (!tree.length) return '（工程目录为空，尚未初始化起始模板）';
  return '```\n' + tree.join('\n') + '\n```';
}

function langFor(path: string): string {
  const lower = path.toLowerCase();
  if (/\.(cpp|cc|cxx|hpp)$/.test(lower)) return 'cpp';
  if (/\.(c|h)$/.test(lower)) return 'c';
  if (lower.endsWith('makefile')) return 'makefile';
  if (/\.bat$/.test(lower)) return 'bat';
  if (/\.sh$/.test(lower)) return 'bash';
  if (/\.md$/.test(lower)) return 'markdown';
  return '';
}

function filesBlock(contents: Record<string, string>): string {
  const entries = Object.entries(contents);
  if (!entries.length) return '（学生尚未编写任何源码文件）';
  // 硬性总预算：按「整条条目（含 Markdown 围栏/标题）」累计，避免超出 DeepSeek 上下文。
  const totalBudget = 90000;
  let remaining = totalBudget;
  const parts: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    const [path, content] = entries[i];
    const lang = langFor(path);
    const entry = `### 文件 ${path}\n\`\`\`${lang}\n${content}\n\`\`\``;
    if (entry.length <= remaining) {
      parts.push(entry);
      remaining -= entry.length;
    } else {
      const header = `### 文件 ${path}\n\`\`\`${lang}\n`;
      const footer = '\n```';
      const note = `\n<!-- 该文件已截断（原始 ${content.length} 字符）-->`;
      const take = Math.max(0, remaining - header.length - footer.length - note.length);
      parts.push(`${header}${content.slice(0, take)}${footer}${note}`);
      remaining = 0;
    }
    if (remaining <= 0 && i < entries.length - 1) {
      parts.push('（其余文件因上下文预算已省略）');
      break;
    }
  }
  return parts.join('\n\n');
}

function buildBlock(build: BuildResult | null): string {
  if (!build) return '（尚无最近一次编译/测试结果）';
  if (!build.compileOk) return `最近一次编译失败：${build.error || '未知错误'}`;
  const lines = [
    `最近一次测试：共 ${build.total} 项，通过 ${build.passCount}，失败 ${build.failCount}`,
  ];
  for (const r of build.results) {
    lines.push(`- [${r.pass ? '通过' : '失败'}] ${r.name}${r.note ? '：' + r.note : ''}`);
  }
  return lines.join('\n');
}

export interface StudentProgress {
  completed: string[]; // 已标记完成的阶段，如「阶段 1：词法分析」
  passed: string[]; // 测试已全部通过的阶段
}

function progressBlock(progress?: StudentProgress): string {
  if (!progress) return '（暂无进度记录）';
  return [
    `已完成阶段：${progress.completed.length ? progress.completed.join('、') : '暂无'}`,
    `测试已通过的阶段：${progress.passed.length ? progress.passed.join('、') : '暂无'}`,
  ].join('\n');
}

export function buildContext(
  stage: Stage | undefined,
  ctx: ProjectContext,
  build: BuildResult | null,
  language: 'c' | 'cpp',
  course: CourseBrief,
  progress?: StudentProgress,
  activePath?: string
): string {
  const langNote =
    language === 'cpp'
      ? '\n（学生用 C++ 实现本项目；下文「基础知识」若以 C 为例，请自动换成 C++ 对应写法：std::string/new/iostream 等。）'
      : '';
  const blocks: string[] = [
    '## 课程',
    course.intro.join('\n'),
    '',
    '## 当前阶段',
    stageBlock(stage, language),
    langNote,
    '',
    '## 学习进度',
    progressBlock(progress),
  ];
  if (activePath) {
    blocks.push('', '## 学生当前焦点', `正在编辑的文件：${activePath}`);
  }
  blocks.push('', '## 工程文件树', treeBlock(ctx.tree), '', '## 文件内容', filesBlock(ctx.contents), '', '## 测试结果', buildBlock(build));
  return blocks.join('\n');
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export function buildMessages(
  mode: AiMode,
  stage: Stage | undefined,
  ctx: ProjectContext,
  build: BuildResult | null,
  language: 'c' | 'cpp',
  course: CourseBrief,
  userText?: string,
  history?: HistoryTurn[],
  progress?: StudentProgress,
  activePath?: string
): { role: 'system' | 'user' | 'assistant'; content: string }[] {
  const system = `${baseSystem(language, course)}\n\n${modeInstruction(mode, language, course)}`;
  const user = `${buildContext(stage, ctx, build, language, course, progress, activePath)}${userText && userText.trim() ? '\n\n## 学生补充\n' + userText.trim() : ''}`;
  const msgs: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
  if (history && history.length) {
    // 历史对话放在「当前提问」之前，让 AI 记得之前的上下文。
    msgs.splice(1, 0, ...history);
  }
  return msgs;
}
