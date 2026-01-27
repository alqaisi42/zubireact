import { NextResponse } from "next/server";
import { getConnection } from "@/infrastructure/db/sqlServer";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const invoiceId = Number(id);
    
    if (!invoiceId || Number.isNaN(invoiceId)) {
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    const conn = await getConnection();
    const request = conn.request();

    if (type === "header") {
      // Invoice_Header_Details
      const result = await request
        .input("invoiceId", invoiceId)
        .query(`
          SELECT  
            I.ID,
            I.Invoices_Number AS InvoiceNumber,
            I.Invoices_Date AS InvoiceDate,
            C.Clients_ClientName AS ClientName,
            M.Matters_Name AS MatterName,
            M.Matters_MatterCode AS MatterCode,
            I.Invoice_DiscountValue AS Discount,
            CUR.ID AS CurrencyID,
            CUR.Currencies_Name AS Currency,
            CUR.Currencies_Symbol AS CurrencySymbol,
            CUR.Currencies_ExchangeRate AS ExchangeRate,
            C.ID AS ClientID,
            M.ID AS MatterID
          FROM Invoices I
          INNER JOIN Clients C ON I.Invoices_Clients_ID = C.ID
          INNER JOIN Matters M ON I.Invoices_Matter_ID = M.ID
          INNER JOIN Currencies CUR ON I.Invoice_Currencies_ID = CUR.ID
          WHERE I.ID = @invoiceId
        `);

      return NextResponse.json({ header: result.recordset[0] || null });
    }

    if (type === "included-timesheets") {
      // Get_Full_Details_of_Included_T
      const result = await request
        .input("invoiceId", invoiceId)
        .query(`
          SELECT 
            TS.ID AS TimesheetID,
            TS.TimeSheet_Date,
            TS.TimeSheet_TimeDuration,
            TS.TimeSheet_Comments,
            C.Clients_ClientName,
            M.Matters_Name,
            M.Matters_MatterCode,
            U.Users_DisplayName,
            TS.TimeSheet_Cost AS DailyRating
          FROM TimeSheet TS
          JOIN Clients C ON TS.TimeSheet_Clients_ID = C.ID
          JOIN Matters M ON TS.TimeSheet_Matters_ID = M.ID
          JOIN Users U ON TS.TimeSheet_Users_ID = U.ID
          WHERE TS.ID IN (
            SELECT InvoiceDetails_TimeSheet_ID 
            FROM InvoiceDetails 
            WHERE InvoiceDetails_Invoices_ID = @invoiceId
          )
          ORDER BY TS.TimeSheet_Date
        `);

      return NextResponse.json({ timesheets: result.recordset || [] });
    }

    if (type === "included-costs") {
      // Get_Included_Timesheet_Costs
      const result = await request
        .input("invoiceId", invoiceId)
        .query(`
          SELECT 
            IDT.ID AS InvoiceDetailID,
            IDT.InvoiceDetails_TimeSheet_ID AS TimesheetID,
            CAST(TS.TimeSheet_TimeDuration AS FLOAT) * CAST(TS.TimeSheet_Cost AS FLOAT) * CAST(CUR.Currencies_ExchangeRate AS FLOAT) AS Cost
          FROM InvoiceDetails IDT
          JOIN TimeSheet TS ON IDT.InvoiceDetails_TimeSheet_ID = TS.ID
          JOIN Invoices I ON IDT.InvoiceDetails_Invoices_ID = I.ID
          JOIN Currencies CUR ON I.Invoice_Currencies_ID = CUR.ID
          WHERE IDT.InvoiceDetails_Invoices_ID = @invoiceId
        `);

      return NextResponse.json({ costs: result.recordset || [] });
    }

    if (type === "available-timesheets") {
      // Get available timesheets
      const result = await request
        .input("invoiceId", invoiceId)
        .query(`
          SELECT 
            TS.ID AS TimesheetID,
            TS.TimeSheet_Date,
            TS.TimeSheet_TimeDuration,
            TS.TimeSheet_Comments,
            C.Clients_ClientName,
            M.Matters_Name,
            M.Matters_MatterCode,
            U.Users_DisplayName,
            TS.TimeSheet_Cost AS DailyRating
          FROM TimeSheet TS
          JOIN Clients C ON TS.TimeSheet_Clients_ID = C.ID
          JOIN Matters M ON TS.TimeSheet_Matters_ID = M.ID
          JOIN Users U ON TS.TimeSheet_Users_ID = U.ID
          WHERE TS.ID NOT IN (
            SELECT InvoiceDetails_TimeSheet_ID 
            FROM InvoiceDetails 
            WHERE InvoiceDetails_Invoices_ID = @invoiceId
          )
          AND TS.TimeSheet_TimeSheetStatuses_ID = 3
          AND TS.TimeSheet_BillingStatuses_ID = 1
          AND TS.TimeSheet_Clients_ID = (
            SELECT Invoices_Clients_ID FROM Invoices WHERE ID = @invoiceId
          )
          AND TS.TimeSheet_Matters_ID = (
            SELECT Invoices_Matter_ID FROM Invoices WHERE ID = @invoiceId
          )
          ORDER BY TS.TimeSheet_Date
        `);

      return NextResponse.json({ timesheets: result.recordset || [] });
    }

    if (type === "expenses") {
      // Get_Invoice_Expenses
      const result = await request
        .input("invoiceId", invoiceId)
        .query(`
          SELECT 
            ID,
            InvoiceExpenses_ExpenseName AS ExpenseName,
            InvoiceExpenses_Amount AS Amount
          FROM InvoiceExpenses
          WHERE InvoiceExpenses_Invoices_ID = @invoiceId
        `);

      return NextResponse.json({ expenses: result.recordset || [] });
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  } catch (error: any) {
    console.error("GET /api/invoices/[id] error", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch invoice data" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const invoiceId = Number(id);
    
    if (!invoiceId || Number.isNaN(invoiceId)) {
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    const body = await req.json();
    const {
      invoiceNumber,
      invoiceDate,
      timesheetIds,
      expenses,
      totalCost,
      discountValue = 0,
      currencyId = 83,
    } = body;

    if (!invoiceNumber || !invoiceDate) {
      return NextResponse.json(
        { error: "Invoice number and date are required" },
        { status: 400 }
      );
    }

    const conn = await getConnection();
    const request = conn.request();

    // Build expenses values strings
    const expensesNames = expenses?.map((e: any) => e.ExpenseName || e.name || "").join(",") || "";
    const expensesAmounts = expenses?.map((e: any) => String(e.Amount || e.amount || 0)).join(",") || "";
    const timesheetIdList = Array.isArray(timesheetIds) ? timesheetIds.join(",") : "";

    const query = `
      DECLARE @RETVALUE INT;
      DECLARE @AffectedRows INT = 0;

      IF OBJECT_ID('tempdb..#ExpensesSplitTbl') IS NOT NULL DROP TABLE #ExpensesSplitTbl;
      IF OBJECT_ID('tempdb..#AmountSplitTbl') IS NOT NULL DROP TABLE #AmountSplitTbl;
      IF OBJECT_ID('tempdb..#TimeSheetIDTbl') IS NOT NULL DROP TABLE #TimeSheetIDTbl;

      CREATE TABLE #ExpensesSplitTbl (counter INT IDENTITY(1,1), value NVARCHAR(300));
      CREATE TABLE #AmountSplitTbl (counter INT IDENTITY(1,1), value NVARCHAR(50));
      CREATE TABLE #TimeSheetIDTbl (counter INT IDENTITY(1,1), value NVARCHAR(50));

      BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE Invoices
        SET 
          Invoices_Number = @invoiceNumber,
          Invoices_Date = CAST(@invoiceDate AS DATETIME),
          Invoice_DiscountValue = @discountValue,
          Invoice_Currencies_ID = @currencyId
        WHERE ID = @invoiceId;

        SET @AffectedRows += @@ROWCOUNT;

        DELETE FROM InvoiceDetails WHERE InvoiceDetails_Invoices_ID = @invoiceId;

        IF @timesheetIdList IS NOT NULL AND @timesheetIdList <> ''
        BEGIN
          INSERT INTO #TimeSheetIDTbl 
          SELECT value FROM dbo.fn_Split(@timesheetIdList, ',') WHERE value <> '';

          INSERT INTO InvoiceDetails (InvoiceDetails_Invoices_ID, InvoiceDetails_TimeSheet_ID)
          SELECT @invoiceId, CAST(value AS INT) FROM #TimeSheetIDTbl;

          SET @AffectedRows += @@ROWCOUNT;
        END

        DELETE FROM InvoiceExpenses WHERE InvoiceExpenses_Invoices_ID = @invoiceId;

        IF @expensesNames IS NOT NULL AND @expensesNames <> ''
           AND @amountValues IS NOT NULL AND @amountValues <> ''
        BEGIN
          INSERT INTO #ExpensesSplitTbl 
          SELECT value FROM dbo.fn_Split(@expensesNames, ',');

          INSERT INTO #AmountSplitTbl 
          SELECT value FROM dbo.fn_Split(@amountValues, ',');

          INSERT INTO InvoiceExpenses (InvoiceExpenses_Invoices_ID, InvoiceExpenses_ExpenseName, InvoiceExpenses_Amount)
          SELECT @invoiceId, e.value, CAST(a.value AS FLOAT)
          FROM #ExpensesSplitTbl e
          JOIN #AmountSplitTbl a ON e.counter = a.counter;

          SET @AffectedRows += @@ROWCOUNT;
        END;

        COMMIT;
        SET @RETVALUE = 1;

      END TRY
      BEGIN CATCH
        ROLLBACK;
        SET @RETVALUE = 0;
        SET @AffectedRows = 0;
        THROW;
      END CATCH;

      IF OBJECT_ID('tempdb..#ExpensesSplitTbl') IS NOT NULL DROP TABLE #ExpensesSplitTbl;
      IF OBJECT_ID('tempdb..#AmountSplitTbl') IS NOT NULL DROP TABLE #AmountSplitTbl;
      IF OBJECT_ID('tempdb..#TimeSheetIDTbl') IS NOT NULL DROP TABLE #TimeSheetIDTbl;

      SELECT @RETVALUE AS ReturnValue, @AffectedRows AS AffectedRows;
    `;

    request.input("invoiceId", invoiceId);
    request.input("invoiceNumber", invoiceNumber);
    request.input("invoiceDate", invoiceDate);
    request.input("timesheetIdList", timesheetIdList);
    request.input("expensesNames", expensesNames);
    request.input("amountValues", expensesAmounts);
    request.input("discountValue", discountValue);
    request.input("currencyId", currencyId);

    const result = await request.query(query);
    const returnValue = result.recordset[0]?.ReturnValue;

    if (returnValue === 1) {
      return NextResponse.json({ success: true, message: "Invoice updated successfully" });
    } else {
      return NextResponse.json(
        { error: "Update failed. Please verify the data." },
        { status: 400 }
      );
    }
  } catch (error: any) {
    console.error("PUT /api/invoices/[id] error", error);
    return NextResponse.json(
      { error: error?.message || "Failed to update invoice" },
      { status: 500 }
    );
  }
}
