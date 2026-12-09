/** How an agent's message reaches another agent (D-082). */
export type Peers = {
  /** Runs the agent in the thread; resolves with the run's id once it stopped. */
  work(threadId: string, agentMemberId: string): Promise<string>;
  /** Whether a run is going on in the thread. */
  busy(threadId: string): boolean;
};
