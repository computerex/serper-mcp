#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";

// Get API key from environment
const SERPER_API_KEY = process.env.SERPER_API_KEY;

if (!SERPER_API_KEY) {
  console.error("Error: SERPER_API_KEY environment variable is required");
  process.exit(1);
}

// Create MCP server
const server = new Server(
  {
    name: "serper-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "search",
        description: "Search the web using Google Search via Serper API. Returns organic search results, knowledge graph, people also ask, and related searches.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Search query to find information on the web",
            },
            num: {
              type: "number",
              description: "Number of results to return (default: 10, max: 100)",
              default: 10,
            },
          },
          required: ["query"],
        },
      },
    ],
  };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "search") {
    const { query, num = 10 } = args;

    try {
      const response = await axios.post(
        "https://google.serper.dev/search",
        {
          q: query,
          num: Math.min(num, 100),
        },
        {
          headers: {
            "X-API-KEY": SERPER_API_KEY,
            "Content-Type": "application/json",
          },
        }
      );

      const data = response.data;

      // Format results
      let formattedResults = "";

      // Knowledge Graph
      if (data.knowledgeGraph) {
        formattedResults += "== Knowledge Graph ==\n";
        if (data.knowledgeGraph.title) {
          formattedResults += `Title: ${data.knowledgeGraph.title}\n`;
        }
        if (data.knowledgeGraph.description) {
          formattedResults += `Description: ${data.knowledgeGraph.description}\n`;
        }
        if (data.knowledgeGraph.attributes) {
          formattedResults += "Attributes:\n";
          for (const [key, value] of Object.entries(data.knowledgeGraph.attributes)) {
            formattedResults += `  ${key}: ${value}\n`;
          }
        }
        formattedResults += "\n";
      }

      // Organic Results
      if (data.organic && data.organic.length > 0) {
        formattedResults += `== Organic Search Results (${data.organic.length} results) ==\n\n`;
        data.organic.forEach((result, index) => {
          formattedResults += `${index + 1}. ${result.title}\n`;
          formattedResults += `   URL: ${result.link}\n`;
          if (result.snippet) {
            formattedResults += `   ${result.snippet}\n`;
          }
          formattedResults += "\n";
        });
      }

      // People Also Ask
      if (data.peopleAlsoAsk && data.peopleAlsoAsk.length > 0) {
        formattedResults += "== People Also Ask ==\n\n";
        data.peopleAlsoAsk.forEach((item, index) => {
          formattedResults += `Q${index + 1}: ${item.question}\n`;
          if (item.snippet) {
            formattedResults += `A: ${item.snippet}\n`;
          }
          formattedResults += `\n`;
        });
      }

      // Related Searches
      if (data.relatedSearches && data.relatedSearches.length > 0) {
        formattedResults += "== Related Searches ==\n";
        data.relatedSearches.forEach((item) => {
          formattedResults += `- ${item.query}\n`;
        });
      }

      return {
        content: [
          {
            type: "text",
            text: formattedResults,
          },
        ],
      };
    } catch (error) {
      if (error.response) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error.response.status} - ${JSON.stringify(error.response.data)}`,
            },
          ],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  return {
    content: [
      {
        type: "text",
        text: `Unknown tool: ${name}`,
      },
    ],
    isError: true,
  };
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Serper MCP Server running...");
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});