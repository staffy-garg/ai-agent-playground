// All HTTP calls to our own backend. No API keys exist anywhere in the frontend.
import axios from 'axios';

const http = axios.create({ baseURL: '/api', timeout: 500_000 });
const data = (request) => request.then((response) => response.data);

export const getHealth = () => data(http.get('/health'));
export const getAgents = () => data(http.get('/agents')).then((body) => body.agents);
export const getTools = () => data(http.get('/tools')).then((body) => body.tools);
export const getExecutions = () => data(http.get('/executions'));
export const sendChat = (payload) => data(http.post('/agent/chat', payload));
export const getConversations = () => data(http.get('/conversations')).then((body) => body.conversations);
export const getConversation = (id) => data(http.get(`/conversations/${id}`));
export const deleteConversation = (id) => data(http.delete(`/conversations/${id}`));
export const clearConversation = (id) => data(http.post(`/conversations/${id}/clear`));
export const executeTool = (name, args) => data(http.post(`/tools/${name}/execute`, { args }));

export const errorMessage = (error) =>
  error.response?.data?.error?.message ??
  (error.code === 'ECONNABORTED' ? 'The request timed out' : 'Cannot reach the backend. Is it running on port 4000?');
