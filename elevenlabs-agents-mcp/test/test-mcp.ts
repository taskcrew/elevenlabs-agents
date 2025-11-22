/**
 * Test script for the ElevenLabs MCP server
 * Run with: npm run test
 */

import axios from 'axios';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env.local' });

const MCP_URL = process.env.MCP_URL || 'http://localhost:3000/api/mcp';

interface JSONRPCRequest {
  jsonrpc: '2.0';
  method: string;
  params?: any;
  id: number;
}

interface JSONRPCResponse {
  jsonrpc: '2.0';
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
  id: number;
}

class MCPTestClient {
  private requestId = 1;

  async sendRequest(method: string, params?: any): Promise<any> {
    const request: JSONRPCRequest = {
      jsonrpc: '2.0',
      method,
      params,
      id: this.requestId++
    };

    try {
      console.log(`\n📤 Sending: ${method}`);
      console.log('Params:', JSON.stringify(params, null, 2));

      const response = await axios.post<JSONRPCResponse>(MCP_URL, request, {
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.data.error) {
        console.error('❌ Error:', response.data.error);
        throw new Error(response.data.error.message);
      }

      console.log('✅ Response:', JSON.stringify(response.data.result, null, 2));
      return response.data.result;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('❌ Request failed:', error.message);
        if (error.response) {
          console.error('Response:', error.response.data);
        }
      } else {
        console.error('❌ Error:', error);
      }
      throw error;
    }
  }

  async initialize() {
    return this.sendRequest('initialize');
  }

  async listTools() {
    return this.sendRequest('tools/list');
  }

  async callTool(name: string, args?: any) {
    return this.sendRequest('tools/call', { name, arguments: args });
  }
}

async function runTests() {
  console.log('🚀 Starting ElevenLabs MCP Server Tests\n');
  console.log(`📍 Server URL: ${MCP_URL}\n`);

  const client = new MCPTestClient();

  try {
    // Test 1: Initialize
    console.log('=== Test 1: Initialize ===');
    await client.initialize();

    // Test 2: List tools
    console.log('\n=== Test 2: List Tools ===');
    const tools = await client.listTools();

    // Test 3: List agents
    console.log('\n=== Test 3: List Agents ===');
    const agentsResult = await client.callTool('list_agents');

    // Parse the response to get agents
    let agents = [];
    try {
      const content = agentsResult.content[0].text;
      const parsed = JSON.parse(content);
      agents = parsed.agents || [];
      console.log(`Found ${agents.length} agents`);
    } catch (e) {
      console.log('Could not parse agents response');
    }

    // Test 4: Get agent details (if agents exist)
    if (agents.length > 0) {
      console.log('\n=== Test 4: Get Agent Details ===');
      const firstAgent = agents[0];
      console.log(`Getting details for agent: ${firstAgent.name}`);
      await client.callTool('get_agent', { agent_id: firstAgent.agent_id });
    }

    // Test 5: Initiate a call (optional - requires a valid agent)
    if (agents.length > 0) {
      console.log('\n=== Test 5: Initiate Agent Call (Async) ===');
      console.log('⚠️  This will start a real conversation with the agent');

      // Uncomment to test (this will use your ElevenLabs credits)
      /*
      const callResult = await client.callTool('initiate_agent_call', {
        agent_id: agents[0].agent_id,
        initial_message: 'Hello, this is a test message.',
        wait_for_completion: false
      });

      // Parse job ID from response
      const callContent = JSON.parse(callResult.content[0].text);
      const jobId = callContent.job_id;
      console.log(`Job ID: ${jobId}`);

      // Test 6: Check call status
      console.log('\n=== Test 6: Check Call Status ===');
      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      await client.callTool('check_call_status', { job_id: jobId });
      */
    }

    console.log('\n✅ All tests completed successfully!');
  } catch (error) {
    console.error('\n❌ Tests failed:', error);
    process.exit(1);
  }
}

// Run tests if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  runTests().catch(console.error);
}