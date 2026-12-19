import type { Decision, Question, Turn } from '../ports/assistant';
import { proposalsOf } from './proposals';

const outcomes: Record<Decision | 'pending', string> = {
  pending: 'waiting for your decision',
  accepted: 'accepted',
  undone: 'accepted, then undone',
  dismissed: 'dismissed',
  failed: 'could not be done',
  expired: 'expired',
};

function timeOf(at: string | undefined) {
  if (!at || Number.isNaN(Date.parse(at))) return '';
  return new Date(at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function heading(author: 'You' | 'Agent', at: string | undefined) {
  const time = timeOf(at);
  return '**' + author + '**' + (time ? ' (' + time + ')' : '');
}

function answerText(question: { questions: Question[] } | undefined, answers: NonNullable<Turn['answered']>['answers']) {
  return answers.map(answer => {
    const prompt = question?.questions.find(item => item.id === answer.questionId);
    const label = answer.text ?? prompt?.choices.find(choice => choice.id === answer.choiceId)?.label ?? 'Answer sent';
    return '- ' + (prompt ? prompt.text + ' ' : '') + label;
  });
}

function blockOf(turn: Turn, context: { questions: Map<string, { questions: Question[] }>; proposals: ReturnType<typeof proposalsOf> }) {
  const { message, notice, question, answered, comparison, activity, diagram, mockup, images, proposal, files, file, viewing, at } = turn;
  const you: string[] = [];
  const agent: string[] = [];
  if (message) {
    (message.author === 'You' ? you : agent).push(message.text);
    if (message.author === 'You' && viewing?.length) you.push('_About ' + viewing.join(', ') + '_');
  }
  if (files?.length) you.push('Files: ' + files.map(item => item.name).join(', '));
  if (answered) you.push(...answerText(context.questions.get(answered.id), answered.answers));
  if (notice) agent.push('_' + notice + '_');
  if (question) agent.push(...question.questions.map(item => '- ' + item.text));
  if (comparison) agent.push('Screen comparison: ' + comparison.title);
  if (activity) agent.push('Activity chart: ' + activity.title);
  if (diagram) agent.push('Diagram: ' + diagram.title);
  if (mockup) agent.push('Mockup: ' + mockup.title);
  if (images?.length) agent.push('Pictures: ' + images.map(item => item.label).join(', '));
  if (file) agent.push('File: ' + file.name + ' (version ' + file.version + ')');
  if (proposal) {
    const status = context.proposals.get(proposal.id)?.status ?? proposal.status;
    agent.push('Proposal: ' + proposal.summary + ' (' + outcomes[status] + ')');
  }
  return [
    ...(you.length ? [{ author: 'You' as const, at, lines: you }] : []),
    ...(agent.length ? [{ author: 'Agent' as const, at, lines: agent }] : []),
  ];
}

type Block = ReturnType<typeof blockOf>[number];

function merged(blocks: Block[]) {
  const runs: Block[] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (last?.author === block.author) last.lines.push(...block.lines);
    else runs.push({ ...block, lines: [...block.lines] });
  }
  return runs.map(run => heading(run.author, run.at) + '\n\n' + run.lines.join('\n\n'));
}

export function transcriptMarkdown(title: string, turns: readonly Turn[]) {
  const ordered = turns.toSorted((a, b) => a.sequence - b.sequence);
  const questions = new Map(ordered.flatMap(turn => turn.question ? [[turn.question.id, turn.question] as const] : []));
  const proposals = proposalsOf(ordered);
  const blocks = ordered.flatMap(turn => blockOf(turn, { questions, proposals }));
  return ['# ' + title, ...merged(blocks)].join('\n\n') + '\n';
}
