import { getConnection } from "@/infrastructure/db/sqlServer";

/** Format a date for SQL Server (YYYY-MM-DD HH:mm:ss). Use "start" for 00:00:00, "end" for 23:59:59.997 */
function formatDateForSql(d: Date, kind: "start" | "end"): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  if (kind === "start") {
    return `${y}-${m}-${day} 00:00:00`;
  }
  return `${y}-${m}-${day} 23:59:59.997`;
}

export type TimesheetReportRow = {
  id: number;
  activityId: number | null;
  activityName: string;
  activityIsActive: boolean;
  numberOfMinutes: number;
  clientId: number;
  clientName: string;
  clientCode: string | null;
  clientStatusId: number | null;
  clientIsActive: boolean;
  clientTracking: boolean;
  clientContactPerson: string;
  clientContactPersonMobile: string | null;
  clientContactPersonEmail: string | null;
  clientAddress: string;
  clientTelephone: string | null;
  clientFax: string | null;
  clientWebsite: string | null;
  matterId: number;
  matterName: string;
  matterCode: string | null;
  groupName: string | null;
  groupIsActive: boolean | null;
  timeSheetDate: Date;
  timeDuration: number;
  timeSheetHours: number;
  timeSheetCost: number;
  timeSheetStatusId: number | null;
  billingStatusId: number | null;
  matterStatusId: number | null;
  comments: string;
  timeSheetIsActive: boolean;
  attName: string | null;
  timeSheetStatus: string | null;
  billingStatus: string | null;
  matterStatus: string | null;
  displayName: string;
  adUserName: string | null;
  costPerTimeUnit: number;
  isSuperAdmin: boolean;
  userIsActive: boolean;
  userLevelId: number | null;
  email: string | null;
  paymentType: number | null;
  rating: number;
  dailyRating: number;
  hourlyRating: number;
  invoiceDate: Date;
};

export type ReportFilters = {
  clientsList?: number[];
  usersList?: number[];
  groupsList?: number[];
  mattersList?: number[];
  activitiesList?: number[];
  clientStatus?: number | null;
  timeSheetStatus?: number | null;
  billingStatus?: number | null;
  matterStatus?: number | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  fullPeriod?: boolean;
  paymentType?: number | null;
};

export type ReportSummary = {
  totalDuration: number;
  dailyRating: number;
  hourlyRating: number;
  totalRating: number;
  totalAmount: number;
};

export async function getTimesheetReport(
  filters: ReportFilters = {},
): Promise<TimesheetReportRow[]> {
  const conn = await getConnection();
  const request = conn.request();

  // Build filter parameters
  const clientsList = filters.clientsList?.join(",") || "";
  const usersList = filters.usersList?.join(",") || "";
  const groupsList = filters.groupsList?.join(",") || "";
  const mattersList = filters.mattersList?.join(",") || "";
  const activitiesList = filters.activitiesList?.join(",") || "";
  // Normalize dates to SQL Server–friendly format (YYYY-MM-DD HH:mm:ss) and use full day range
  let dateFrom = "";
  let dateTo = "";
  if (!filters.fullPeriod) {
    const rawFrom = (filters.dateFrom || "").trim();
    const rawTo = (filters.dateTo || "").trim();
    if (rawFrom) {
      const dFrom = new Date(rawFrom);
      if (!Number.isNaN(dFrom.getTime())) {
        dateFrom = formatDateForSql(dFrom, "start");
      }
    }
    if (rawTo) {
      const dTo = new Date(rawTo);
      if (!Number.isNaN(dTo.getTime())) {
        dateTo = formatDateForSql(dTo, "end");
      }
    }
  }

  // Build WHERE clause
  const whereConditions: string[] = ["TimeSheet.TimeSheet_Active = 1", "Clients.Clients_ClientActive = 1"];

  if (clientsList) {
    whereConditions.push(`TimeSheet.TimeSheet_Clients_ID IN (SELECT value FROM dbo.fn_Split('${clientsList}', ','))`);
  }
  if (mattersList) {
    whereConditions.push(`TimeSheet.TimeSheet_Matters_ID IN (SELECT value FROM dbo.fn_Split('${mattersList}', ','))`);
  }
  if (activitiesList) {
    whereConditions.push(`TimeSheet.TimeSheet_Activity_ID IN (SELECT value FROM dbo.fn_Split('${activitiesList}', ','))`);
  }
  if (groupsList) {
    whereConditions.push(`ClientGroups.ClientGroups_Groups_ID IN (SELECT value FROM dbo.fn_Split('${groupsList}', ','))`);
  }
  if (usersList) {
    whereConditions.push(`TimeSheet.TimeSheet_Users_ID IN (SELECT value FROM dbo.fn_Split('${usersList}', ','))`);
  }
  if (dateFrom) {
    whereConditions.push(`TimeSheet.TimeSheet_Date >= CAST('${dateFrom}' AS DATETIME)`);
  }
  if (dateTo) {
    whereConditions.push(`TimeSheet.TimeSheet_Date <= CAST('${dateTo}' AS DATETIME)`);
  }
  if (filters.timeSheetStatus !== null && filters.timeSheetStatus !== undefined) {
    whereConditions.push(`TimeSheet_TimeSheetStatuses_ID = ${filters.timeSheetStatus}`);
  }
  if (filters.billingStatus !== null && filters.billingStatus !== undefined) {
    whereConditions.push(`TimeSheet_BillingStatuses_ID = ${filters.billingStatus}`);
  }
  if (filters.matterStatus !== null && filters.matterStatus !== undefined) {
    whereConditions.push(`Matters.Matters_MatterStatuses_ID = ${filters.matterStatus}`);
  }
  if (filters.clientStatus !== null && filters.clientStatus !== undefined) {
    whereConditions.push(`Clients.Clients_ClientStatuses_ID = ${filters.clientStatus}`);
  }
  if (filters.paymentType !== null && filters.paymentType !== undefined) {
    whereConditions.push(`Clients.Clients_PaymentsType_ID = ${filters.paymentType}`);
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

  const query = `
    SELECT 
      TimeSheet.ID AS ID,
      Activities.ID AS ActivityID,
      ISNULL(Activities_Name, '') AS ActivityName,
      Activities_Active AS ActivityISActive,
      (
        SELECT TOP 1 AdministratorSettings_NumberOfMinutes 
        FROM dbo.AdministratorSettings
      ) AS NumberOfMinutes,
      Clients.ID AS ClientID,
      ISNULL(Clients_ClientName, '') AS ClientName,
      Clients_ClientCode AS ClientCode,
      Clients_ClientStatuses_ID AS ClientStatusID,
      Clients_ClientActive AS ClientIsActive,
      Clients_ClientTracking AS ClientTracking,
      ISNULL(Clients_ClientContactPerson, '') AS ClientContactPerson,
      ISNULL(Clients_ClientContactPerson1Mobile, '') AS ClientContactPerson1Mobile,
      ISNULL(Clients_ClientContactPerson1Email, '') AS ClientContactPerson1Email,
      ISNULL(Clients_ClientAddress, '') AS ClientAddress,
      ISNULL(Clients_ClientTelephone, '') AS ClientTelephone,
      ISNULL(Clients_ClientFax, '') AS ClientFax,
      ISNULL(Clients_ClientWebsite, '') AS ClientWebsite,
      Matters.ID AS MatterID,
      ISNULL(Matters_Name, '') AS MatterName,
      Matters_MatterCode AS MatterCode,
      Groups_GroupName AS GroupName,
      Groups_GroupActive AS GroupIsActive,
      CAST(CONVERT(DATE, TimeSheet.TimeSheet_Date, 103) AS DATETIME) AS TimeSheetDate,
      CAST(TimeSheet_TimeDuration AS FLOAT) AS TimeDuration,
      TimeSheet_Hours AS TimeSheetHours,
      TimeSheet_Cost AS TimeSheetCost,
      TimeSheet_TimeSheetStatuses_ID AS TimeSheetStatusID,
      TimeSheet_BillingStatuses_ID AS BillingStatusID,
      Matters.Matters_MatterStatuses_ID AS MatterStatusID,
      ISNULL(TimeSheet_Comments, '') AS Comments,
      TimeSheet_Active AS TimeSheetISActive,
      ISNULL(TimeSheet_AttName, '') AS AttName,
      TimeSheetStatuses_Name AS TimeSheetStatus,
      BillingStatuses_Name AS BillingStatus,
      MatterStatuses_Name AS MatterStatus,
      ISNULL(Users_DisplayName, '') AS DisplayName,
      ISNULL(Users_ADUserName, '') AS ADUserName,
      Users_CostPerTimeUnit AS CostPerTimeUnit,
      Users_IsSuperAdmin AS IsSuperAdmin,
      Users_Useractive AS UserISActive,
      Users_UserLevels_ID AS UserLevelID,
      ISNULL(Users_Email, '') AS Email,
      Clients.Clients_PaymentsType_ID AS PaymetType,
      ISNULL(TimeSheet_Cost, 0) AS Rating,
      ISNULL(TimeSheet_Cost, 0) AS DailyRating,
      ISNULL(Users_CostPerTimeUnit, 0) AS HourlyRating,
      CAST(CONVERT(DATE, TimeSheet.TimeSheet_Date, 103) AS DATETIME) AS InvoiceDate
    FROM TimeSheet
    LEFT JOIN TimeSheetStatuses ON TimeSheet_TimeSheetStatuses_ID = TimeSheetStatuses.ID
    LEFT JOIN BillingStatuses ON TimeSheet_BillingStatuses_ID = BillingStatuses.ID
    LEFT JOIN Clients ON TimeSheet.TimeSheet_Clients_ID = Clients.ID
    LEFT JOIN Matters ON TimeSheet.TimeSheet_Matters_ID = Matters.ID
    LEFT JOIN MatterStatuses ON Matters.Matters_MatterStatuses_ID = MatterStatuses.ID
    LEFT JOIN Activities ON TimeSheet.TimeSheet_Activity_ID = Activities.ID
    LEFT JOIN Users ON TimeSheet.TimeSheet_Users_ID = Users.ID
    LEFT JOIN ClientGroups ON TimeSheet.TimeSheet_Clients_ID = ClientGroups.ClientGroups_Clients_ID
    LEFT JOIN Groups ON ClientGroups_Groups_ID = Groups.ID
    ${whereClause}
    ORDER BY TimeSheetDate
  `;

  const result = await request.query(query);

  return result.recordset.map((row: any) => ({
    id: row.ID,
    activityId: row.ActivityID ?? null,
    activityName: row.ActivityName ?? "",
    activityIsActive: Boolean(row.ActivityISActive),
    numberOfMinutes: Number(row.NumberOfMinutes ?? 0),
    clientId: row.ClientID,
    clientName: row.ClientName ?? "",
    clientCode: row.ClientCode ?? null,
    clientStatusId: row.ClientStatusID ?? null,
    clientIsActive: Boolean(row.ClientIsActive),
    clientTracking: Boolean(row.ClientTracking),
    clientContactPerson: row.ClientContactPerson ?? "",
    clientContactPersonMobile: row.ClientContactPerson1Mobile ?? null,
    clientContactPersonEmail: row.ClientContactPerson1Email ?? null,
    clientAddress: row.ClientAddress ?? "",
    clientTelephone: row.ClientTelephone ?? null,
    clientFax: row.ClientFax ?? null,
    clientWebsite: row.ClientWebsite ?? null,
    matterId: row.MatterID,
    matterName: row.MatterName ?? "",
    matterCode: row.MatterCode ?? null,
    groupName: row.GroupName ?? null,
    groupIsActive: row.GroupIsActive ?? null,
    timeSheetDate: row.TimeSheetDate ? new Date(row.TimeSheetDate) : new Date(),
    timeDuration: Number(row.TimeDuration ?? 0),
    timeSheetHours: Number(row.TimeSheetHours ?? 0),
    timeSheetCost: Number(row.TimeSheetCost ?? 0),
    timeSheetStatusId: row.TimeSheetStatusID ?? null,
    billingStatusId: row.BillingStatusID ?? null,
    matterStatusId: row.MatterStatusID ?? null,
    comments: row.Comments ?? "",
    timeSheetIsActive: Boolean(row.TimeSheetISActive),
    attName: row.AttName ?? null,
    timeSheetStatus: row.TimeSheetStatus ?? null,
    billingStatus: row.BillingStatus ?? null,
    matterStatus: row.MatterStatus ?? null,
    displayName: row.DisplayName ?? "",
    adUserName: row.ADUserName ?? null,
    costPerTimeUnit: Number(row.CostPerTimeUnit ?? 0),
    isSuperAdmin: Boolean(row.IsSuperAdmin),
    userIsActive: Boolean(row.UserISActive),
    userLevelId: row.UserLevelID ?? null,
    email: row.Email ?? null,
    paymentType: row.PaymetType ?? null,
    rating: Number(row.Rating ?? 0),
    dailyRating: Number(row.DailyRating ?? 0),
    hourlyRating: Number(row.HourlyRating ?? 0),
    invoiceDate: row.InvoiceDate ? new Date(row.InvoiceDate) : new Date(),
  }));
}

export async function getReportSummary(
  filters: ReportFilters = {},
): Promise<ReportSummary> {
  const conn = await getConnection();
  const request = conn.request();

  // Build filter parameters (same as getTimesheetReport), including normalized dates
  const clientsList = filters.clientsList?.join(",") || "";
  const usersList = filters.usersList?.join(",") || "";
  const groupsList = filters.groupsList?.join(",") || "";
  const mattersList = filters.mattersList?.join(",") || "";
  const activitiesList = filters.activitiesList?.join(",") || "";
  let dateFrom = "";
  let dateTo = "";
  if (!filters.fullPeriod) {
    const rawFrom = (filters.dateFrom || "").trim();
    const rawTo = (filters.dateTo || "").trim();
    if (rawFrom) {
      const dFrom = new Date(rawFrom);
      if (!Number.isNaN(dFrom.getTime())) dateFrom = formatDateForSql(dFrom, "start");
    }
    if (rawTo) {
      const dTo = new Date(rawTo);
      if (!Number.isNaN(dTo.getTime())) dateTo = formatDateForSql(dTo, "end");
    }
  }

  // Build WHERE clause (same as getTimesheetReport)
  const whereConditions: string[] = ["TimeSheet.TimeSheet_Active = 1", "Clients.Clients_ClientActive = 1"];

  if (clientsList) {
    whereConditions.push(`TimeSheet.TimeSheet_Clients_ID IN (SELECT value FROM dbo.fn_Split('${clientsList}', ','))`);
  }
  if (mattersList) {
    whereConditions.push(`TimeSheet.TimeSheet_Matters_ID IN (SELECT value FROM dbo.fn_Split('${mattersList}', ','))`);
  }
  if (activitiesList) {
    whereConditions.push(`TimeSheet.TimeSheet_Activity_ID IN (SELECT value FROM dbo.fn_Split('${activitiesList}', ','))`);
  }
  if (groupsList) {
    whereConditions.push(`ClientGroups.ClientGroups_Groups_ID IN (SELECT value FROM dbo.fn_Split('${groupsList}', ','))`);
  }
  if (usersList) {
    whereConditions.push(`TimeSheet.TimeSheet_Users_ID IN (SELECT value FROM dbo.fn_Split('${usersList}', ','))`);
  }
  if (dateFrom) {
    whereConditions.push(`TimeSheet.TimeSheet_Date >= CAST('${dateFrom}' AS DATETIME)`);
  }
  if (dateTo) {
    whereConditions.push(`TimeSheet.TimeSheet_Date <= CAST('${dateTo}' AS DATETIME)`);
  }
  if (filters.timeSheetStatus !== null && filters.timeSheetStatus !== undefined) {
    whereConditions.push(`TimeSheet_TimeSheetStatuses_ID = ${filters.timeSheetStatus}`);
  }
  if (filters.billingStatus !== null && filters.billingStatus !== undefined) {
    whereConditions.push(`TimeSheet_BillingStatuses_ID = ${filters.billingStatus}`);
  }
  if (filters.matterStatus !== null && filters.matterStatus !== undefined) {
    whereConditions.push(`Matters.Matters_MatterStatuses_ID = ${filters.matterStatus}`);
  }
  if (filters.clientStatus !== null && filters.clientStatus !== undefined) {
    whereConditions.push(`Clients.Clients_ClientStatuses_ID = ${filters.clientStatus}`);
  }
  if (filters.paymentType !== null && filters.paymentType !== undefined) {
    whereConditions.push(`Clients.Clients_PaymentsType_ID = ${filters.paymentType}`);
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

  const query = `
    SELECT 
      SUM(CAST(ISNULL(TimeSheet_TimeDuration, '0') AS NUMERIC(18, 2))) AS TotalDuration,
      MAX(ISNULL(ClientRatings.ClientRatings_DailyRating, 0)) AS DailyRating,
      MAX(ISNULL(ClientRatings.ClientRatings_HourlyRating, 0)) AS HourlyRating,
      SUM(CAST(ISNULL(ClientRatings_DailyRating, 0) AS NUMERIC(18, 2))) + 
      SUM(CAST(ISNULL(ClientRatings_HourlyRating, 0) AS NUMERIC(18, 2))) AS TotalRating,
      SUM(CAST(ISNULL(TimeSheet_TimeDuration, '0') AS NUMERIC(18, 2)) * 
        (CAST(ISNULL(ClientRatings_DailyRating, 0) AS NUMERIC(18, 2)) + 
         CAST(ISNULL(ClientRatings_HourlyRating, 0) AS NUMERIC(18, 2)))) AS TotalAmount
    FROM TimeSheet
    LEFT JOIN Clients ON TimeSheet.TimeSheet_Clients_ID = Clients.ID 
    LEFT JOIN Matters ON TimeSheet.TimeSheet_Matters_ID = Matters.ID 
    LEFT JOIN Activities ON TimeSheet.TimeSheet_Activity_ID = Activities.ID 
    LEFT JOIN Users ON TimeSheet.TimeSheet_Users_ID = Users.ID 
    LEFT JOIN ClientGroups ON TimeSheet.TimeSheet_Clients_ID = ClientGroups.ClientGroups_Clients_ID 
    LEFT JOIN ClientRatings ON 
      TimeSheet.TimeSheet_Clients_ID = ClientRatings_Clients_ID AND 
      TimeSheet.TimeSheet_Users_ID = ClientRatings_Users_ID
    ${whereClause}
  `;

  const result = await request.query(query);
  const row = result.recordset[0];

  return {
    totalDuration: Number(row?.TotalDuration ?? 0),
    dailyRating: Number(row?.DailyRating ?? 0),
    hourlyRating: Number(row?.HourlyRating ?? 0),
    totalRating: Number(row?.TotalRating ?? 0),
    totalAmount: Number(row?.TotalAmount ?? 0),
  };
}

export async function checkDuplicateInvoice(
  invoiceNumber: string,
  invoiceDate: string,
  invoiceMatterId: number,
  invoiceClientId: number,
  timesheetIds: number[],
): Promise<boolean> {
  const conn = await getConnection();
  const request = conn.request();

  const timesheetIdList = timesheetIds.join(",");

  const query = `
    DECLARE 
      @InvoiceNumber NVARCHAR(50) = @invoiceNumber,
      @InvoiceDate NVARCHAR(50) = @invoiceDate,
      @InvoiceMatterID INT = @invoiceMatterId,
      @InvoiceClientID INT = @invoiceClientId,
      @TimesheetID NVARCHAR(4000) = @timesheetIdList;

    IF OBJECT_ID('tempdb..#TimeSheetIDTbl') IS NOT NULL DROP TABLE #TimeSheetIDTbl;
    CREATE TABLE #TimeSheetIDTbl (value NVARCHAR(50));
    INSERT INTO #TimeSheetIDTbl
    SELECT value FROM dbo.fn_Split(@TimesheetID, ',') WHERE value <> '';

    IF EXISTS (
      SELECT 1 
      FROM Invoices i
      JOIN InvoiceDetails d ON d.InvoiceDetails_Invoices_ID = i.ID
      WHERE i.Invoices_Number = @InvoiceNumber
        AND i.Invoices_Clients_ID = @InvoiceClientID
        AND i.Invoices_Matter_ID = @InvoiceMatterID
        AND CAST(i.Invoices_Date AS DATE) = CAST(@InvoiceDate AS DATE)
        AND EXISTS (
          SELECT 1 FROM #TimeSheetIDTbl ts
          WHERE CAST(ts.value AS INT) = d.InvoiceDetails_TimeSheet_ID
        )
    )
      SELECT 1 AS IsDuplicate;
    ELSE
      SELECT 0 AS IsDuplicate;

    DROP TABLE #TimeSheetIDTbl;
  `;

  request.input("invoiceNumber", invoiceNumber);
  request.input("invoiceDate", invoiceDate);
  request.input("invoiceMatterId", invoiceMatterId);
  request.input("invoiceClientId", invoiceClientId);
  request.input("timesheetIdList", timesheetIdList);

  const result = await request.query(query);
  return Boolean(result.recordset[0]?.IsDuplicate);
}

export async function addInvoice(
  invoiceNumber: string,
  invoiceDate: string,
  invoiceMatterId: number,
  invoiceClientId: number,
  timesheetIds: number[],
  totalAmount: number,
): Promise<number> {
  const conn = await getConnection();
  const request = conn.request();

  const timesheetIdList = timesheetIds.join(",");

  // This is a simplified version - you may need to adjust based on your stored procedure
  const query = `
    DECLARE @InvoiceID INT;

    IF OBJECT_ID('tempdb..#TimeSheetIDTbl') IS NOT NULL DROP TABLE #TimeSheetIDTbl;
    CREATE TABLE #TimeSheetIDTbl (counter INT IDENTITY(1,1), value NVARCHAR(50));
    INSERT INTO #TimeSheetIDTbl
    SELECT value FROM dbo.fn_Split(@timesheetIdList, ',') WHERE value <> '';

    BEGIN TRY
      BEGIN TRANSACTION;

      INSERT INTO Invoices (
        Invoices_Number,
        Invoices_Date,
        Invoices_Clients_ID,
        Invoices_Matter_ID,
        Invoice_DiscountValue,
        Invoice_Currencies_ID
      )
      VALUES (
        @invoiceNumber,
        CAST(@invoiceDate AS DATETIME),
        @invoiceClientId,
        @invoiceMatterId,
        0,
        83
      );

      SET @InvoiceID = SCOPE_IDENTITY();

      INSERT INTO InvoiceDetails (InvoiceDetails_Invoices_ID, InvoiceDetails_TimeSheet_ID)
      SELECT @InvoiceID, CAST(value AS INT)
      FROM #TimeSheetIDTbl;

      COMMIT;
      SELECT @InvoiceID AS ReturnValue;
    END TRY
    BEGIN CATCH
      ROLLBACK;
      SELECT 0 AS ReturnValue;
      THROW;
    END CATCH;

    IF OBJECT_ID('tempdb..#TimeSheetIDTbl') IS NOT NULL DROP TABLE #TimeSheetIDTbl;
  `;

  request.input("invoiceNumber", invoiceNumber);
  request.input("invoiceDate", invoiceDate);
  request.input("invoiceMatterId", invoiceMatterId);
  request.input("invoiceClientId", invoiceClientId);
  request.input("timesheetIdList", timesheetIdList);
  request.input("totalAmount", String(totalAmount));

  const result = await request.query(query);
  return Number(result.recordset[0]?.ReturnValue ?? 0);
}

export type InvoiceRow = {
  id: number;
  invoiceNumber: string;
  invoiceDate: Date;
  clientName: string;
  matterName: string;
  matterCode: string | null;
};

export async function getInvoices(
  invoiceNumber?: string,
  clientName?: string,
  date?: string,
): Promise<InvoiceRow[]> {
  const conn = await getConnection();
  const request = conn.request();

  // Build parameters for stored procedure
  const invoiceNumberParam = invoiceNumber || "";
  const clientNameParam = clientName || "";
  const dateParam = date || "";

  // Call stored procedure spr_GetInvoices
  const result = await request
    .input("InvoiceNumber", invoiceNumberParam)
    .input("ClientName", clientNameParam)
    .input("Date", dateParam)
    .execute("dbo.spr_GetInvoices");

  return result.recordset.map((row: any) => ({
    id: row.ID,
    invoiceNumber: row.InvoiceNumber || "",
    invoiceDate: row.InvoiceDate ? new Date(row.InvoiceDate) : new Date(),
    clientName: row.ClientName || "",
    matterName: row.MatterName || "",
    matterCode: row.MatterCode || null,
  }));
}
