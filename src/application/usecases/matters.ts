import { getConnection } from "@/infrastructure/db/sqlServer";

export type MatterRow = {
  id: number;
  name: string;
  code: string;
  clientId: number | null;
  clientName: string | null;
  paymentTypeId: number | null;
  paymentType: string | null;
  matterStatusId: number | null;
  statusName: string | null;
};

export type ClientOption = {
  value: number;
  label: string;
};

export type CreateMatterInput = {
  name: string;
  code: string;
  clientId: number;
};

export type UpdateMatterInput = {
  id: number;
  name: string;
  code: string;
  clientId: number;
};

export async function getMatters(): Promise<MatterRow[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT
      M.ID,
      M.Matters_Name,
      M.Matters_MatterCode,
      M.Matters_Clients_ID,
      C.Clients_ClientName AS ClientName,
      M.Matters_PaymentType_ID,
      P.PaymentsType_Type AS PaymentType,
      M.Matters_MatterStatuses_ID,
      S.MatterStatuses_Name AS StatusName
    FROM dbo.Matters M
    LEFT JOIN dbo.Clients C ON M.Matters_Clients_ID = C.ID
    LEFT JOIN dbo.PaymentsType P ON C.Clients_PaymentsType_ID = P.ID
    LEFT JOIN dbo.MatterStatuses S ON M.Matters_MatterStatuses_ID = S.ID
    ORDER BY M.ID
  `);

  return result.recordset.map((row: any) => ({
    id: row.ID,
    name: row.Matters_Name ?? "",
    code: row.Matters_MatterCode ?? "",
    clientId: row.Matters_Clients_ID ?? null,
    clientName: row.ClientName ?? null,
    paymentTypeId: row.Matters_PaymentType_ID ?? null,
    paymentType: row.PaymentType ?? null,
    matterStatusId: row.Matters_MatterStatuses_ID ?? null,
    statusName: row.StatusName ?? null,
  }));
}

export async function getClientOptions(): Promise<ClientOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT 
      ID AS value, 
      Clients_ClientName AS label 
    FROM dbo.Clients
    ORDER BY Clients_ClientName
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export type AddUpdateMatterResult = {
  success: boolean;
  resultCode: number;
  matterId?: number;
  error?: string;
};

export async function addOrUpdateMatter(
  input: CreateMatterInput | UpdateMatterInput,
): Promise<AddUpdateMatterResult> {
  const conn = await getConnection();
  const isUpdate = "id" in input;

  try {
    const request = conn.request();
    if (isUpdate) {
      request.input("ID", (input as UpdateMatterInput).id);
    } else {
      request.input("ID", null);
    }
    request.input("Name", input.name.replace(/'/g, "''"));
    request.input("Code", input.code.replace(/'/g, "''"));
    request.input("ClientID", input.clientId);

    const result = await request.execute("dbo.spr_AddUpdateMatter");
    const resultCode = result.recordset[0]?.Result ?? 0;

    if (resultCode === -1) {
      return {
        success: false,
        resultCode,
        error: "Matter name already exists for this client.",
      };
    }
    if (resultCode === -2) {
      return {
        success: false,
        resultCode,
        error: "Matter record not found (might be deleted).",
      };
    }
    if (resultCode === -3) {
      return {
        success: false,
        resultCode,
        error: "Matter code already exists.",
      };
    }
    if (resultCode === 0) {
      return {
        success: false,
        resultCode,
        error: "Something went wrong. Please try again.",
      };
    }

    return {
      success: true,
      resultCode,
      matterId: resultCode,
    };
  } catch (error: any) {
    return {
      success: false,
      resultCode: 0,
      error: error?.message || "Failed to save matter",
    };
  }
}

export async function deleteMatterById(id: number): Promise<void> {
  const conn = await getConnection();

  await conn.request().input("id", id).query(`
    DELETE FROM dbo.Matters WHERE ID = @id
  `);
}
