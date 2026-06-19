import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { ChatHistoryMessage, ChatRunConfig, ChatUsage } from './types';
import { runKnowledgeAgentStream } from './stream';

const AgentState = Annotation.Root({
  config: Annotation<ChatRunConfig>,
  messages: Annotation<ChatHistoryMessage[]>,
  assistantText: Annotation<string>,
  usage: Annotation<ChatUsage>,
});

async function agentNode(state: typeof AgentState.State) {
  let assistantText = '';
  let usage: ChatUsage = { promptTokens: 0, completionTokens: 0 };

  for await (const chunk of runKnowledgeAgentStream(state.config)) {
    if (chunk.type === 'token') {
      assistantText += chunk.content;
    }
    if (chunk.type === 'usage') {
      usage = chunk.usage;
    }
  }

  return {
    assistantText,
    usage,
  };
}

const workflow = new StateGraph(AgentState)
  .addNode('agent', agentNode)
  .addEdge(START, 'agent')
  .addEdge('agent', END);

export const chatGraph = workflow.compile();

export async function* streamChatGraph(
  config: ChatRunConfig
): AsyncGenerator<{ type: 'token'; content: string } | { type: 'usage'; usage: ChatUsage }> {
  for await (const chunk of runKnowledgeAgentStream(config)) {
    yield chunk;
  }
}
