import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  GetCommand
} from "@aws-sdk/lib-dynamodb";
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import crypto from "crypto";

type TodoItem = {
  id: string;
  titulo: string;
  completada: boolean;
};

const TABLE_NAME = process.env.TABLE_NAME || "tec-practicantes-todo";

const client = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(client);

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    if (event.httpMethod === "GET") {
      return await handleGet();
    }

    if (event.httpMethod === "POST") {
      return await handlePost(event);
    }

    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Método no soportado" })
    };
  } catch (err: any) {
    console.error("Error handler:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Error interno del servidor" })
    };
  }
};

async function handleGet(): Promise<APIGatewayProxyResult> {
  try {
    const command = new ScanCommand({ TableName: TABLE_NAME });
    const result = await ddb.send(command);

    const items = (result.Items || []) as TodoItem[];

    return {
      statusCode: 200,
      body: JSON.stringify(items)
    };
  } catch (err: any) {
    console.error("GET error:", err);
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Error leyendo la tabla" })
    };
  }
}


async function handlePost(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (!event.body) {
    return { statusCode: 400, body: JSON.stringify({ error: "Body requerido" }) };
  }

  let payload: any;
  try {
    payload = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "JSON inválido" }) };
  }

  
  if (!payload.titulo || typeof payload.titulo !== "string") {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "El campo 'titulo' (string) es obligatorio" })
    };
  }

  
  if (payload.id && typeof payload.id === "string") {
    try {
      
      const getCmd = new GetCommand({ TableName: TABLE_NAME, Key: { id: payload.id } });
      const getRes = await ddb.send(getCmd);

      if (!getRes.Item) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: "No existe la tarea con ese id" })
        };
      }

      const updateParams = {
        TableName: TABLE_NAME,
        Key: { id: payload.id },
        UpdateExpression: "SET #t = :t, #c = :c",
        ExpressionAttributeNames: { "#t": "titulo", "#c": "completada" },
        ExpressionAttributeValues: {
          ":t": payload.titulo,
          ":c": typeof payload.completada === "boolean" ? payload.completada : false
        },
        ReturnValues: "UPDATED_NEW" as const
      };

      const updateCmd = new UpdateCommand(updateParams);
      const updateRes = await ddb.send(updateCmd);

      return {
        statusCode: 200,
        body: JSON.stringify(updateRes.Attributes)
      };
    } catch (err: any) {
      console.error("POST update error:", err);
      return { statusCode: 400, body: JSON.stringify({ error: "Error al actualizar" }) };
    }
  }

  
  const newItem: TodoItem = {
    id: crypto.randomUUID(),
    titulo: payload.titulo,
    completada: false
  };

  try {
    const putCmd = new PutCommand({
      TableName: TABLE_NAME,
      Item: newItem
    });

    await ddb.send(putCmd);

    return {
      statusCode: 200,
      body: JSON.stringify(newItem)
    };
  } catch (err: any) {
    console.error("POST create error:", err);
    return { statusCode: 400, body: JSON.stringify({ error: "Error al crear la tarea" }) };
  }
}
