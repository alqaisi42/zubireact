import { getConnection } from "@/infrastructure/db/sqlServer";

export type ClientRow = {
  id: number;
  clientName: string;
  clientCode: string | null;
  clientStatusId: number | null;
  statusName: string | null;
  clientActive: boolean;
  clientTracking: boolean;
  clientContactPerson: string | null;
  clientContactPersonMobile: string | null;
  clientContactPersonEmail: string | null;
  clientAddress: string | null;
  clientTelephone: string | null;
  clientFax: string | null;
  clientWebsite: string | null;
  paymentsTypeId: number | null;
  paymentType: string | null;
  currencyId: number | null;
  currencyName: string | null;
  contractValue: number;
};

export type ClientStatusOption = {
  value: number;
  label: string;
};

export type CurrencyOption = {
  value: number;
  label: string;
};

export type PaymentsTypeOption = {
  value: number;
  label: string;
};

export type CreateClientInput = {
  clientName: string;
  clientCode: string | null;
  clientStatusId: number | null;
  clientContactPerson: string | null;
  clientContactPersonMobile: string | null;
  clientContactPersonEmail: string | null;
  clientAddress: string | null;
  clientTelephone: string | null;
  clientFax: string | null;
  paymentsTypeId: number | null;
  currencyId: number | null;
  contractValue: number;
};

export type UpdateClientInput = {
  id: number;
  clientName: string;
  clientCode: string | null;
  clientStatusId: number | null;
  clientContactPerson: string | null;
  clientContactPersonMobile: string | null;
  clientContactPersonEmail: string | null;
  clientAddress: string | null;
  clientTelephone: string | null;
  clientFax: string | null;
  paymentsTypeId: number | null;
  currencyId: number | null;
  contractValue: number;
};

export async function getClients(): Promise<ClientRow[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT
      C.ID,
      C.Clients_ClientName,
      C.Clients_ClientCode,
      C.Clients_ClientStatuses_ID,
      S.ClientStatuses_Name AS StatusName,
      C.Clients_ClientActive,
      C.Clients_ClientTracking,
      C.Clients_ClientContactPerson,
      C.Clients_ClientContactPerson1Mobile,
      C.Clients_ClientContactPerson1Email,
      C.Clients_ClientAddress,
      C.Clients_ClientTelephone,
      C.Clients_ClientFax,
      C.Clients_ClientWebsite,
      C.Clients_PaymentsType_ID,
      P.PaymentsType_Type AS PaymentType,
      C.Clients_Currencies_ID,
      CU.Currencies_Name AS CurrencyName,
      C.Clients_ContractValue
    FROM dbo.Clients C
    LEFT JOIN dbo.ClientStatuses S ON C.Clients_ClientStatuses_ID = S.ID
    LEFT JOIN dbo.PaymentsType P ON C.Clients_PaymentsType_ID = P.ID
    LEFT JOIN dbo.Currencies CU ON C.Clients_Currencies_ID = CU.ID
    ORDER BY C.ID
  `);

  return result.recordset.map((row: any) => ({
    id: row.ID,
    clientName: row.Clients_ClientName ?? "",
    clientCode: row.Clients_ClientCode ?? null,
    clientStatusId: row.Clients_ClientStatuses_ID ?? null,
    statusName: row.StatusName ?? null,
    clientActive: Boolean(row.Clients_ClientActive),
    clientTracking: Boolean(row.Clients_ClientTracking),
    clientContactPerson: row.Clients_ClientContactPerson ?? null,
    clientContactPersonMobile: row.Clients_ClientContactPerson1Mobile ?? null,
    clientContactPersonEmail: row.Clients_ClientContactPerson1Email ?? null,
    clientAddress: row.Clients_ClientAddress ?? null,
    clientTelephone: row.Clients_ClientTelephone ?? null,
    clientFax: row.Clients_ClientFax ?? null,
    clientWebsite: row.Clients_ClientWebsite ?? null,
    paymentsTypeId: row.Clients_PaymentsType_ID ?? null,
    paymentType: row.PaymentType ?? null,
    currencyId: row.Clients_Currencies_ID ?? null,
    currencyName: row.CurrencyName ?? null,
    contractValue: Number(row.Clients_ContractValue ?? 0),
  }));
}

export async function getClientStatuses(): Promise<ClientStatusOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT 
      ID AS value,
      ClientStatuses_Name AS label
    FROM dbo.ClientStatuses
    WHERE ClientStatuses_Name IS NOT NULL
    ORDER BY ClientStatuses_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export async function getCurrencies(): Promise<CurrencyOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT 
      ID AS value,
      CONCAT(Currencies_Name, ' (', Currencies_Symbol, ')') AS label
    FROM dbo.Currencies
    ORDER BY Currencies_Name
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export async function getPaymentsTypes(): Promise<PaymentsTypeOption[]> {
  const conn = await getConnection();

  const result = await conn.request().query(`
    SELECT 
      ID AS value,
      PaymentsType_Type AS label
    FROM dbo.PaymentsType
    ORDER BY PaymentsType_Type
  `);

  return result.recordset.map((row: any) => ({
    value: row.value,
    label: row.label ?? "",
  }));
}

export type AddUpdateClientResult = {
  success: boolean;
  resultCode: number;
  clientId?: number;
  error?: string;
};

export async function addOrUpdateClient(
  input: CreateClientInput | UpdateClientInput,
): Promise<AddUpdateClientResult> {
  const conn = await getConnection();
  const isUpdate = "id" in input;

  try {
    const request = conn.request();
    if (isUpdate) {
      request.input("ClientID", (input as UpdateClientInput).id);
    } else {
      request.input("ClientID", null);
    }
    request.input("ClientName", input.clientName.replace(/'/g, "''"));
    request.input("ClientCode", input.clientCode?.trim() || null);
    request.input("ClientStatus", input.clientStatusId || null);
    request.input("ClientContactPerson", input.clientContactPerson?.replace(/'/g, "''") || "");
    request.input("ClientContactPersonMobile", input.clientContactPersonMobile?.replace(/'/g, "''") || "");
    request.input("ClientContactPersonEmail", input.clientContactPersonEmail?.replace(/'/g, "''") || "");
    request.input("ClientAddress", input.clientAddress?.replace(/'/g, "''") || "");
    request.input("ClientTelephone", input.clientTelephone?.replace(/'/g, "''") || "");
    request.input("ClientFax", input.clientFax?.replace(/'/g, "''") || "");
    request.input("ClientWebsite", null);
    request.input("ClientTracking", 1);
    request.input("PaymentsTypeID", input.paymentsTypeId || null);
    request.input("CurrencyID", input.currencyId || null);
    request.input("ContractValue", input.contractValue || 0);

    const result = await request.execute("dbo.spr_AddUpdateClients");
    const resultCode = result.recordset[0]?.Result ?? 0;

    if (resultCode === -1) {
      return {
        success: false,
        resultCode,
        error: "Client name already exists.",
      };
    }
    if (resultCode === -2) {
      return {
        success: false,
        resultCode,
        error: "Client does not exist.",
      };
    }
    if (resultCode === -3) {
      return {
        success: false,
        resultCode,
        error: "Client code already exists.",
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
      clientId: resultCode,
    };
  } catch (error: any) {
    return {
      success: false,
      resultCode: 0,
      error: error?.message || "Failed to save client",
    };
  }
}

export async function deleteClientById(id: number): Promise<void> {
  const conn = await getConnection();

  await conn.request().input("id", id).query(`
    DELETE FROM dbo.Clients WHERE ID = @id
  `);
}
