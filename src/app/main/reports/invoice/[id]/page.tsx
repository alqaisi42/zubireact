"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { DataTable } from "@/presentation/components/DataTable";
import jsPDF from "jspdf";
import type { BillingStatusOption } from "@/application/usecases/timesheets";

// Helper function to convert amount to words
function convertAmountToWords(amount: number): string {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  function convertHundreds(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100)
      return (
        tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "")
      );
    return (
      ones[Math.floor(n / 100)] +
      " Hundred" +
      (n % 100 ? " " + convertHundreds(n % 100) : "")
    );
  }

  function convertThousands(n: number): string {
    if (n < 1000) return convertHundreds(n);
    return (
      convertHundreds(Math.floor(n / 1000)) +
      " Thousand" +
      (n % 1000 ? " " + convertHundreds(n % 1000) : "")
    );
  }

  const [dollarsStr, centsStr] = amount.toFixed(2).split(".");
  const dollars = parseInt(dollarsStr, 10);
  const cents = parseInt(centsStr, 10);
  const dollarWords = convertThousands(dollars);
  // Ensure cents are always 2 digits (pad with 0 if needed)
  const formattedCents = centsStr.padStart(2, "0");
  return `U.S. Dollars ${dollarWords || "Zero"} & ${formattedCents}/100.`;
}

type InvoiceHeader = {
  ID: number;
  InvoiceNumber: string;
  InvoiceDate: string;
  ClientName: string;
  MatterName: string;
  MatterCode: string;
  Discount: number;
  CurrencyID: number;
  Currency: string;
  CurrencySymbol: string;
  ExchangeRate: number;
  ClientID: number;
  MatterID: number;
};

type TimesheetRow = {
  TimesheetID: number;
  TimeSheet_Date: string;
  TimeSheet_TimeDuration: number;
  TimeSheet_Comments: string;
  Clients_ClientName: string;
  Matters_Name: string;
  Matters_MatterCode: string;
  Users_DisplayName: string;
  DailyRating: number;
  Cost?: number; // Added for merged table
};

type TimesheetCost = {
  InvoiceDetailID: number;
  TimesheetID: number;
  Cost: number;
};

type Expense = {
  ID?: number;
  ExpenseName: string;
  Amount: number;
};

export default function InvoiceEditPage() {
  const router = useRouter();
  const params = useParams();
  const invoiceId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // Invoice Header
  const [invoiceHeader, setInvoiceHeader] = useState<InvoiceHeader | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [discount, setDiscount] = useState(0);

  // Included Timesheets
  const [includedTimesheets, setIncludedTimesheets] = useState<TimesheetRow[]>([]);
  const [selectedTimesheetIds, setSelectedTimesheetIds] = useState<Set<number>>(new Set());
  const [initialSelectedTimesheetIds, setInitialSelectedTimesheetIds] = useState<Set<number>>(new Set());
  const [includedCosts, setIncludedCosts] = useState<TimesheetCost[]>([]);
  
  // Billing Statuses
  const [billingStatuses, setBillingStatuses] = useState<BillingStatusOption[]>([]);

  // Available Timesheets
  const [availableTimesheets, setAvailableTimesheets] = useState<TimesheetRow[]>([]);

  // Expenses
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Original data for change tracking
  const [originalData, setOriginalData] = useState<{
    invoiceNumber: string;
    invoiceDate: string;
    discount: number;
    selectedTimesheetIds: Set<number>;
    expenses: Expense[];
  } | null>(null);

  // Totals
  const [totalDuration, setTotalDuration] = useState(0);
  const [totalCost, setTotalCost] = useState(0);

  useEffect(() => {
    if (invoiceId) {
      loadInvoiceData();
      loadBillingStatuses();
    }
  }, [invoiceId]);

  // Check if there are unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    if (!originalData) return false;
    
    // Check invoice number
    if (invoiceNumber.trim() !== originalData.invoiceNumber) return true;
    
    // Check invoice date
    if (invoiceDate !== originalData.invoiceDate) return true;
    
    // Check discount
    if (discount !== originalData.discount) return true;
    
    // Check selected timesheets
    if (selectedTimesheetIds.size !== originalData.selectedTimesheetIds.size) return true;
    for (const id of selectedTimesheetIds) {
      if (!originalData.selectedTimesheetIds.has(id)) return true;
    }
    for (const id of originalData.selectedTimesheetIds) {
      if (!selectedTimesheetIds.has(id)) return true;
    }
    
    // Check expenses
    if (expenses.length !== originalData.expenses.length) return true;
    for (let i = 0; i < expenses.length; i++) {
      const exp = expenses[i];
      const origExp = originalData.expenses[i];
      if (!origExp || exp.ExpenseName !== origExp.ExpenseName || exp.Amount !== origExp.Amount) {
        return true;
      }
    }
    
    return false;
  }, [originalData, invoiceNumber, invoiceDate, discount, selectedTimesheetIds, expenses]);

  async function loadBillingStatuses() {
    try {
      const res = await fetch("/api/timesheets?type=billingStatuses");
      const data = await res.json();
      if (res.ok) {
        setBillingStatuses(data.billingStatuses || []);
      }
    } catch (err) {
      console.error("Failed to load billing statuses", err);
    }
  }

  async function imageToBase64(url: string): Promise<string> {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("Error converting image to base64:", error);
      return "";
    }
  }

  async function drawInvoicePages(
    doc: jsPDF,
    opts: {
      pageWidth: number;
      pageHeight: number;
      leftMargin: number;
      dataToUse: { invoiceNumber: string; invoiceDate: string; selectedTimesheetIds: Set<number>; expenses: Expense[] };
      cost: number;
      invoiceHeader: InvoiceHeader | null;
    }
  ) {
    const { pageWidth, pageHeight, leftMargin, dataToUse, cost, invoiceHeader } = opts;
    let currentY = 40;
    const logoUrl =
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
    try {
      const logoBase64 = await imageToBase64(logoUrl);
      if (logoBase64) {
        const img = document.createElement("img");
        img.src = logoBase64;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => {
            const maxWidth = 100;
            const maxHeight = 60;
            let logoWidth = img.naturalWidth;
            let logoHeight = img.naturalHeight;
            const widthRatio = maxWidth / logoWidth;
            const heightRatio = maxHeight / logoHeight;
            const ratio = Math.min(widthRatio, heightRatio, 1);
            logoWidth = logoWidth * ratio;
            logoHeight = logoHeight * ratio;
            const xPosition = pageWidth - logoWidth - leftMargin;
            doc.addImage(logoBase64, "PNG", xPosition, currentY, logoWidth, logoHeight);
            resolve();
          };
          img.onerror = reject;
        });
      }
    } catch {
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          doc.addImage(logoBase64, "PNG", pageWidth - 100 - leftMargin, currentY, 100, 60);
        }
      } catch {
        // ignore
      }
    }

    currentY = 100;
    doc.setFontSize(11);
    doc.setFont("Helvetica", "bold");
    const title = "Note of Professional Charges";
    const titleWidth = doc.getTextWidth(title);
    const titleX = (pageWidth - titleWidth) / 2;
    doc.text(title, titleX, currentY);
    doc.setLineWidth(0.5);
    doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

    currentY = 130;
    doc.setFontSize(11);
    const midX = 150;
    const clientDetails = [
      { label: "Client:", value: invoiceHeader?.ClientName || "-" },
      { label: "File No.:", value: invoiceHeader?.MatterCode || "-" },
      { label: "Invoice No.:", value: dataToUse.invoiceNumber || "-" },
      { label: "Re:", value: invoiceHeader?.MatterName || "-" },
      {
        label: "Date:",
        value: dataToUse.invoiceDate ? new Date(dataToUse.invoiceDate).toLocaleDateString("en-GB") : new Date().toLocaleDateString("en-GB"),
      },
    ];
    clientDetails.forEach((item, i) => {
      doc.setFont("Helvetica", "bold");
      doc.text(item.label, leftMargin, currentY + i * 20);
      doc.setFont("Helvetica", "normal");
      doc.text(item.value || "-", midX, currentY + i * 20);
    });

    currentY = currentY + clientDetails.length * 20 + 20;
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(11);
    const headerHeight = 20;
    const col1Width = 350;
    const col2Width = 200;
    const tableWidth = col1Width + col2Width;
    const tableStartX = (pageWidth - tableWidth) / 2;
    const padding = 8;

    doc.setFillColor(230, 230, 230);
    doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
    doc.setDrawColor(0, 0, 0);
    doc.rect(tableStartX, currentY, tableWidth, headerHeight);
    const descHeaderText = "Description";
    const descHeaderWidth = doc.getTextWidth(descHeaderText);
    const descHeaderX = tableStartX + (col1Width - descHeaderWidth) / 2;
    doc.text(descHeaderText, descHeaderX, currentY + 14);
    const amountHeaderText = "Amount in U.S. Dollars";
    const amountHeaderLines = doc.splitTextToSize(amountHeaderText, col2Width - padding * 2);
    const amountHeaderWidth = doc.getTextWidth(amountHeaderLines[0]);
    const amountHeaderX = tableStartX + col1Width + (col2Width - amountHeaderWidth) / 2;
    const amountHeaderY = currentY + (amountHeaderLines.length === 1 ? 14 : 10);
    doc.text(amountHeaderLines, amountHeaderX, amountHeaderY);
    doc.line(tableStartX + col1Width, currentY, tableStartX + col1Width, currentY + headerHeight);

    currentY += headerHeight;
    doc.setFont("Helvetica", "normal");
    const bodyHeight = 20;
    doc.rect(tableStartX, currentY, tableWidth, bodyHeight);
    doc.line(tableStartX + col1Width, currentY, tableStartX + col1Width, currentY + bodyHeight);
    const descText = "Professional Charges (as per attached breakdown)";
    const descLines = doc.splitTextToSize(descText, col1Width - padding * 2);
    doc.text(descLines, tableStartX + padding, currentY + 14);
    const bodyAmountText = cost.toFixed(2);
    const bodyAmountWidth = doc.getTextWidth(bodyAmountText);
    const bodyAmountX = tableStartX + col1Width + col2Width - padding - bodyAmountWidth;
    doc.text(bodyAmountText, bodyAmountX, currentY + 14);

    currentY += bodyHeight;
    doc.setFillColor(180, 180, 180);
    doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
    doc.setDrawColor(0, 0, 0);
    doc.rect(tableStartX, currentY, tableWidth, headerHeight);
    doc.line(tableStartX + col1Width, currentY, tableStartX + col1Width, currentY + headerHeight);
    doc.setFont("Helvetica", "bold");
    doc.text("Total", tableStartX + padding, currentY + 14);
    const totalAmountText = cost.toFixed(2);
    const totalAmountWidth = doc.getTextWidth(totalAmountText);
    const totalAmountX = tableStartX + col1Width + col2Width - padding - totalAmountWidth;
    doc.text(totalAmountText, totalAmountX, currentY + 14);

    currentY = currentY + headerHeight + 30;
    doc.setFont("Times New Roman", "bold");
    doc.setFontSize(14);
    const amountInWords = convertAmountToWords(cost);
    doc.text("Total Amount Due:", leftMargin, currentY);
    doc.setFont("Times New Roman", "normal");
    const amountLines = doc.splitTextToSize(amountInWords, pageWidth - leftMargin - 150 - 40);
    doc.text(amountLines, leftMargin + 150, currentY);

    currentY += 40;
    doc.setFont("Times New Roman", "bold");
    doc.setFontSize(14);
    doc.text("Method of Payment:", leftMargin, currentY);
    currentY += 20;
    doc.setFont("Times New Roman", "normal");
    doc.setFontSize(14);
    const paymentText = [
      "Kindly arrange for the transfer of the amount to our bank account with the Capital",
      "Bank of Jordan with the following particulars:",
      "",
      "ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS",
      "ACCOUNT NO.: 02103/224332/00",
      "CAPITAL BANK OF JORDAN",
      "SWIFT CODE : EFBKJOAM",
      "",
      "                 CORRESPONDING BANK:",
      "                 BANK OF NEW YORK",
      "                 HEAD OFFICE",
      "                 48 WALL STREET",
      "                 NEW YORK, NEW YORK 10286",
      "                 ACC. NO. 8900331305",
      "                 Swift Code: IRVTUS3N",
      "                 ABA No. 021000018",
      "",
      "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
    ];
    const boldLines = new Set([
      "ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS",
      "ACCOUNT NO.: 02103/224332/00",
      "CAPITAL BANK OF JORDAN",
      "SWIFT CODE : EFBKJOAM",
      "                 CORRESPONDING BANK:",
      "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
    ]);
    const lineSpacing = 18;
    const maxTextWidth = pageWidth - leftMargin - 40;
    paymentText.forEach((line) => {
      if (currentY > pageHeight - 40) {
        doc.addPage();
        currentY = 40;
      }
      const isBold = boldLines.has(line.trim());
      doc.setFont("Times New Roman", isBold ? "bold" : "normal");
      const textLines = doc.splitTextToSize(line, maxTextWidth);
      textLines.forEach((textLine: string, index: number) => {
        if (currentY > pageHeight - 40) {
          doc.addPage();
          currentY = 40;
        }
        doc.text(textLine, leftMargin, currentY);
        if (index < textLines.length - 1) {
          currentY += lineSpacing;
        }
      });
      currentY += lineSpacing;
    });
  }

  async function drawBreakdownPages(
    doc: jsPDF,
    opts: {
      pageWidth: number;
      pageHeight: number;
      leftMargin: number;
      selectedTimesheets: TimesheetRow[];
      invoiceHeader: InvoiceHeader | null;
    }
  ) {
    const { pageWidth, pageHeight, leftMargin, selectedTimesheets, invoiceHeader } = opts;
    let currentY = 40;
    const logoUrl =
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
    let logoHeight = 80;
    try {
      const logoBase64 = await imageToBase64(logoUrl);
      if (logoBase64) {
        const img = document.createElement("img");
        img.src = logoBase64;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => {
            const maxWidth = 120;
            const maxHeight = 80;
            let logoWidth = img.naturalWidth;
            let calculatedLogoHeight = img.naturalHeight;
            const widthRatio = maxWidth / logoWidth;
            const heightRatio = maxHeight / calculatedLogoHeight;
            const ratio = Math.min(widthRatio, heightRatio, 1);
            logoWidth = logoWidth * ratio;
            calculatedLogoHeight = calculatedLogoHeight * ratio;
            logoHeight = calculatedLogoHeight;
            doc.addImage(logoBase64, "PNG", leftMargin, currentY, logoWidth, calculatedLogoHeight);
            resolve();
          };
          img.onerror = reject;
        });
      }
    } catch {
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          doc.addImage(logoBase64, "PNG", leftMargin, currentY, 120, 80);
          logoHeight = 80;
        }
      } catch {
        // ignore
      }
    }

    currentY = currentY + logoHeight + 50;
    doc.setFontSize(11);
    doc.setFont("Times", "bold");
    const title = "Breakdown of Professional Charges";
    const titleWidth = doc.getTextWidth(title);
    const titleX = (pageWidth - titleWidth) / 2;
    doc.text(title, titleX, currentY);
    doc.setLineWidth(0.5);
    doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

    const headers = ["Date", "Description", "Lawyer", "Rate in $", "Hours", "Total"];
    const colWidths = [80, 120, 80, 70, 50, 70];
    const padding = 8;
    const totalWidth = colWidths.reduce((a, b) => a + b, 0);
    const startX = (pageWidth - totalWidth) / 2;

    currentY = currentY + 40;
    doc.setFontSize(10);
    doc.setFont("Times", "bold");
    const clientLabelWidth = doc.getTextWidth("Client :");
    const matterLabelWidth = doc.getTextWidth("Matter :");
    const matterNoLabelWidth = doc.getTextWidth("Matter No. :");
    const maxLabelWidth = Math.max(clientLabelWidth, matterLabelWidth, matterNoLabelWidth);
    const labelStartX = startX;
    const valueOffset = maxLabelWidth + 20;

    doc.setFont("Times", "bold");
    doc.text("Client :", labelStartX, currentY);
    doc.setFont("Times", "normal");
    doc.text(`${invoiceHeader?.ClientName || "-"}`, labelStartX + valueOffset, currentY);
    currentY = currentY + 15;
    doc.setFont("Times", "bold");
    doc.text("Matter :", labelStartX, currentY);
    doc.setFont("Times", "normal");
    doc.text(`${invoiceHeader?.MatterName || "-"}`, labelStartX + valueOffset, currentY);
    currentY = currentY + 15;
    doc.setFont("Times", "bold");
    doc.text("Matter No. :", labelStartX, currentY);
    doc.setFont("Times", "normal");
    doc.text(`${invoiceHeader?.MatterCode || "-"}`, labelStartX + valueOffset, currentY);

    currentY = currentY + 30;
    doc.setFont("Times", "bold");
    doc.setFontSize(10);
    const headerRowHeight = 20;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(2);
    doc.rect(startX, currentY, totalWidth, headerRowHeight);
    doc.setLineWidth(1);
    let x = startX;
    headers.forEach((h, i) => {
      if (i > 0) {
        doc.line(x, currentY, x, currentY + headerRowHeight);
      }
      x += colWidths[i];
    });
    const lineHeight = 12;
    const centerCols = new Set([0, 3, 4, 5]);
    x = startX;
    headers.forEach((h, i) => {
      const headerLines = doc.splitTextToSize(h, colWidths[i] - padding * 2);
      const lines = Array.isArray(headerLines) ? headerLines : [headerLines];
      const blockHeight = lines.length * lineHeight;
      const vertOffset = Math.max(0, (headerRowHeight - blockHeight) / 2);
      const cellCenterX = x + colWidths[i] / 2;
      lines.forEach((line: string, lineIdx: number) => {
        const y = currentY + vertOffset + lineHeight + lineIdx * lineHeight;
        if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
        else doc.text(line, x + padding, y);
      });
      x += colWidths[i];
    });

    currentY += 20;
    doc.setFont("Times", "normal");
    doc.setFontSize(10);
    let calculatedTotalCost = 0;
    let calculatedTotalDuration = 0;

    for (const row of selectedTimesheets) {
      if (currentY > pageHeight - 80) {
        doc.addPage();
        currentY = 40;
      }
      const date = row.TimeSheet_Date
        ? new Date(row.TimeSheet_Date).toLocaleDateString("en-GB")
        : "";
      const desc = row.TimeSheet_Comments || "";
      const lawyer = row.Users_DisplayName || "";
      const rate = Number(row.DailyRating) || 0;
      const hours = Number(row.TimeSheet_TimeDuration) || 0;
      const cost = row.Cost !== undefined ? Number(row.Cost) : rate * hours;
      calculatedTotalCost += cost;
      calculatedTotalDuration += hours;
      const rowData = [date, desc, lawyer, rate.toFixed(2), hours.toFixed(2), cost.toFixed(2)];
      const lineHeights = rowData.map((cell, i) =>
        doc.splitTextToSize(cell.toString(), colWidths[i] - padding * 2).length
      );
      const maxLines = Math.max(...lineHeights);
      const rowHeight = maxLines * 12 + padding;
      x = startX;
      rowData.forEach((cell, i) => {
        const lines = doc.splitTextToSize(cell.toString(), colWidths[i] - padding * 2);
        doc.rect(x, currentY, colWidths[i], rowHeight);
        const blockHeight = lines.length * 12;
        const vertOffset = Math.max(0, (rowHeight - blockHeight) / 2);
        const cellCenterX = x + colWidths[i] / 2;
        lines.forEach((line: string, lineIndex: number) => {
          const y = currentY + vertOffset + 12 + lineIndex * 12;
          if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
          else doc.text(line, x + padding, y);
        });
        x += colWidths[i];
      });
      currentY += rowHeight;
    }

    if (currentY > pageHeight - 60) {
      doc.addPage();
      currentY = 40;
    }
    doc.setFont("Times", "bold");
    const totalRowHeight = 25;
    const mergedLeftWidth = colWidths.slice(0, 4).reduce((a, b) => a + b, 0);
    const hoursColStartX = startX + mergedLeftWidth;
    const totalColStartX = hoursColStartX + colWidths[4];
    doc.setFillColor(229, 229, 229);
    doc.rect(hoursColStartX, currentY, colWidths[4], totalRowHeight, "F");
    doc.rect(totalColStartX, currentY, colWidths[5], totalRowHeight, "F");
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(2);
    const hoursAndTotalWidth = colWidths[4] + colWidths[5];
    doc.line(hoursColStartX, currentY, hoursColStartX, currentY + totalRowHeight);
    doc.line(hoursColStartX, currentY, hoursColStartX + hoursAndTotalWidth, currentY);
    doc.line(hoursColStartX + hoursAndTotalWidth, currentY, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
    doc.line(hoursColStartX, currentY + totalRowHeight, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
    doc.setLineWidth(1);
    doc.line(totalColStartX, currentY, totalColStartX, currentY + totalRowHeight);
    doc.setTextColor(0, 0, 0);
    const totalVertOffset = Math.max(0, (totalRowHeight - 12) / 2);
    doc.text("Total", hoursColStartX + colWidths[4] / 2, currentY + totalVertOffset + 12, { align: "center" });
    const totalText = calculatedTotalCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    doc.text(totalText, totalColStartX + colWidths[5] / 2, currentY + totalVertOffset + 12, { align: "center" });
  }

  async function generateInvoicePDF() {
    let dataToUse: {
      invoiceNumber: string;
      invoiceDate: string;
      discount: number;
      selectedTimesheetIds: Set<number>;
      expenses: Expense[];
    };
    let costToUse: number;

    if (hasUnsavedChanges && originalData) {
      dataToUse = originalData;
      const originalTimesheets = includedTimesheets.filter((ts) =>
        originalData.selectedTimesheetIds.has(ts.TimesheetID)
      );
      const originalTimesheetCost = originalTimesheets.reduce(
        (sum, ts) => sum + (Number(ts.Cost) || 0),
        0
      );
      const originalExpensesCost = originalData.expenses.reduce(
        (sum, exp) => sum + (Number(exp.Amount) || 0),
        0
      );
      costToUse = originalTimesheetCost + originalExpensesCost - (originalData.discount || 0);
    } else {
      dataToUse = {
        invoiceNumber,
        invoiceDate,
        discount,
        selectedTimesheetIds,
        expenses,
      };
      costToUse = Number(totalCost) || 0;
    }

    const cost = costToUse;
    try {
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;

      await drawInvoicePages(doc, {
        pageWidth,
        pageHeight,
        leftMargin,
        dataToUse,
        cost,
        invoiceHeader,
      });

      doc.addPage();
      const selectedTimesheetsForBreakdown = includedTimesheets.filter((ts) =>
        dataToUse.selectedTimesheetIds.has(ts.TimesheetID)
      );
      if (selectedTimesheetsForBreakdown.length > 0) {
        await drawBreakdownPages(doc, {
          pageWidth,
          pageHeight,
          leftMargin,
          selectedTimesheets: selectedTimesheetsForBreakdown,
          invoiceHeader,
        });
      }

      doc.save(`Invoice_${dataToUse.invoiceNumber}.pdf`);
      alert("Invoice and breakdown PDF generated successfully!");
    } catch (error: unknown) {
      console.error("Error generating invoice PDF:", error);
      alert(`Error generating PDF: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  async function generateBreakdownPDF() {
    // Get selected timesheets
    const selectedTimesheets = includedTimesheets.filter((ts) =>
      selectedTimesheetIds.has(ts.TimesheetID)
    );

    if (selectedTimesheets.length === 0) {
      alert("Please select at least one timesheet to generate the breakdown");
      return;
    }

    try {
      // Create PDF document
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;
      let currentY = 40;

      // Add logo in top left - maintain aspect ratio
      const logoUrl =
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
      let logoHeight = 80; // Default height for fallback
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          // Create an image element to get actual dimensions
          const img = document.createElement("img");
          img.src = logoBase64;
          
          await new Promise<void>((resolve, reject) => {
            img.onload = () => {
              // Calculate dimensions maintaining aspect ratio - increased size
              const maxWidth = 120;
              const maxHeight = 80;
              let logoWidth = img.naturalWidth;
              let calculatedLogoHeight = img.naturalHeight;
              
              // Scale down if needed while maintaining aspect ratio
              const widthRatio = maxWidth / logoWidth;
              const heightRatio = maxHeight / calculatedLogoHeight;
              const ratio = Math.min(widthRatio, heightRatio, 1); // Don't scale up
              
              logoWidth = logoWidth * ratio;
              calculatedLogoHeight = calculatedLogoHeight * ratio;
              logoHeight = calculatedLogoHeight; // Store for title positioning
              
              doc.addImage(logoBase64, "PNG", leftMargin, currentY, logoWidth, calculatedLogoHeight);
              resolve();
            };
            img.onerror = reject;
          });
        }
      } catch (error) {
        console.error("Error loading logo:", error);
        // Fallback to fixed size if image loading fails - increased size
        try {
          const logoBase64 = await imageToBase64(logoUrl);
          if (logoBase64) {
            doc.addImage(logoBase64, "PNG", leftMargin, currentY, 120, 80);
            logoHeight = 80;
          }
        } catch (fallbackError) {
          console.error("Fallback logo loading also failed:", fallbackError);
        }
      }

      // Title: "Breakdown of Professional Charges" (centered, bold, with underline)
      // Position title two rows below logo (logo ends at currentY + logoHeight, add ~50pt for two rows)
      currentY = currentY + logoHeight + 50;
      doc.setFontSize(11);
      doc.setFont("Times", "bold");
      const title = "Breakdown of Professional Charges";
      const titleWidth = doc.getTextWidth(title);
      const titleX = (pageWidth - titleWidth) / 2;
      doc.text(title, titleX, currentY);
      // Underline
      doc.setLineWidth(0.5);
      doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

      // Calculate table width first to center both labels and table
      const headers = ["Date", "Description", "Lawyer", "Rate in $", "Hours", "Total"];
      // Reduced widths for Description (180->120) and Lawyer (110->80) columns
      const colWidths = [80, 120, 80, 70, 50, 70];
      const padding = 8;
      const totalWidth = colWidths.reduce((a, b) => a + b, 0);
      // Center table horizontally
      const startX = (pageWidth - totalWidth) / 2;

      // Client Info (Titles bold, values normal) - positioned below title with spacing, centered
      currentY = currentY + 40; // Space after title (increased by 10pt for extra line)
      doc.setFontSize(10); // Reduced font size
      
      // Calculate the longest line width to center all labels
      doc.setFont("Times", "bold");
      const clientLabelWidth = doc.getTextWidth("Client :");
      const matterLabelWidth = doc.getTextWidth("Matter :");
      const matterNoLabelWidth = doc.getTextWidth("Matter No. :");
      const maxLabelWidth = Math.max(clientLabelWidth, matterLabelWidth, matterNoLabelWidth);
      
      // Calculate text positions to align with table (centered)
      const labelStartX = startX; // Align labels with table start
      const valueOffset = maxLabelWidth + 20; // Space between label and value
      
      doc.setFont("Times", "bold");
      doc.text("Client :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${invoiceHeader?.ClientName || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      currentY = currentY + 15; // Next line - reduced spacing
      doc.setFont("Times", "bold");
      doc.text("Matter :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${invoiceHeader?.MatterName || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      currentY = currentY + 15; // Next line - reduced spacing
      doc.setFont("Times", "bold");
      doc.text("Matter No. :", labelStartX, currentY);
      doc.setFont("Times", "normal");
      doc.text(
        `${invoiceHeader?.MatterCode || "-"}`,
        labelStartX + valueOffset,
        currentY
      );

      // Table headers - positioned below client info with spacing, centered
      currentY = currentY + 30; // Space after client info

      // Draw header row with thick borders
      doc.setFont("Times", "bold");
      doc.setFontSize(10); // Reduced font size
      const headerRowHeight = 20;
      
      // Draw outer border for header row (thick)
      doc.setDrawColor(0, 0, 0); // Black
      doc.setLineWidth(2); // Thick outer border
      doc.rect(startX, currentY, totalWidth, headerRowHeight);
      
      // Draw internal borders between columns (thin)
      doc.setLineWidth(1); // Thin internal borders
      let x = startX;
      headers.forEach((h, i) => {
        if (i > 0) {
          doc.line(x, currentY, x, currentY + headerRowHeight);
        }
        x += colWidths[i];
      });
      
      // Draw header text: Date, Rate in $, Hours, Total = center horizontal + vertical; others as is
      const lineHeight = 12;
      const centerCols = new Set([0, 3, 4, 5]);
      x = startX;
      headers.forEach((h, i) => {
        const headerLines = doc.splitTextToSize(h, colWidths[i] - padding * 2);
        const lines = Array.isArray(headerLines) ? headerLines : [headerLines];
        const blockHeight = lines.length * lineHeight;
        const vertOffset = Math.max(0, (headerRowHeight - blockHeight) / 2);
        const cellCenterX = x + colWidths[i] / 2;
        lines.forEach((line: string, lineIdx: number) => {
          const y = currentY + vertOffset + lineHeight + lineIdx * lineHeight;
          if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
          else doc.text(line, x + padding, y);
        });
        x += colWidths[i];
      });

      // Table rows
      currentY += 20;
      doc.setFont("Times", "normal");
      doc.setFontSize(10); // Reduced font size

      // Calculate total cost and total duration as sum of all row values
      let calculatedTotalCost = 0;
      let calculatedTotalDuration = 0;

      for (let row of selectedTimesheets) {
        // Check if we need a new page
        if (currentY > pageHeight - 80) {
          doc.addPage();
          currentY = 40;
        }

        const date = row.TimeSheet_Date
          ? new Date(row.TimeSheet_Date).toLocaleDateString("en-GB")
          : "";
        const desc = row.TimeSheet_Comments || "";
        const lawyer = row.Users_DisplayName || "";
        const rate = Number(row.DailyRating) || 0;
        const hours = Number(row.TimeSheet_TimeDuration) || 0;
        // Calculate total as rate * hours, or use Cost if available
        const cost = row.Cost !== undefined ? Number(row.Cost) : rate * hours;
        
        // Add to calculated totals
        calculatedTotalCost += cost;
        calculatedTotalDuration += hours;

        const rowData = [date, desc, lawyer, rate.toFixed(2), hours.toFixed(2), cost.toFixed(2)];

        // Calculate height for wrapped text
        const lineHeights = rowData.map((cell, i) => {
          return doc.splitTextToSize(
            cell.toString(),
            colWidths[i] - padding * 2
          ).length;
        });

        const maxLines = Math.max(...lineHeights);
        const rowHeight = maxLines * 12 + padding;

        x = startX;
        rowData.forEach((cell, i) => {
          const lines = doc.splitTextToSize(
            cell.toString(),
            colWidths[i] - padding * 2
          );
          doc.rect(x, currentY, colWidths[i], rowHeight);
          const blockHeight = lines.length * 12;
          const vertOffset = Math.max(0, (rowHeight - blockHeight) / 2);
          const cellCenterX = x + colWidths[i] / 2;
          lines.forEach((line: string, lineIndex: number) => {
            const y = currentY + vertOffset + 12 + (lineIndex * 12);
            if (centerCols.has(i)) doc.text(line, cellCenterX, y, { align: "center" });
            else doc.text(line, x + padding, y);
          });
          x += colWidths[i];
        });

        currentY += rowHeight;
      }

      // Total row - positioned at bottom right of table
      if (currentY > pageHeight - 60) {
        doc.addPage();
        currentY = 40;
      }

      doc.setFont("Times", "bold");
      const totalRowHeight = 25;
      
      // Calculate positions for merged left cells, Hours and Total columns
      const mergedLeftWidth = colWidths.slice(0, 4).reduce((a, b) => a + b, 0); // Merge first 4 columns
      const hoursColStartX = startX + mergedLeftWidth;
      const totalColStartX = hoursColStartX + colWidths[4];

      // Draw total row with light grey background - only for Hours and Total columns
      doc.setFillColor(229, 229, 229); // Light grey #e5e5e5
      // Fill only Hours and Total columns (left merged cells stay white/empty - no borders)
      doc.rect(hoursColStartX, currentY, colWidths[4], totalRowHeight, "F");
      doc.rect(totalColStartX, currentY, colWidths[5], totalRowHeight, "F");

      // Draw borders for Hours and Total columns - "Total" cell (Hours column) has borders on all sides
      doc.setDrawColor(0, 0, 0); // Black
      doc.setLineWidth(2); // Thick outer border
      
      // Calculate width for Hours + Total columns only
      const hoursAndTotalWidth = colWidths[4] + colWidths[5];
      
      // Draw borders for "Total" cell (Hours column) - all four sides
      // Left border for Hours column (Total cell)
      doc.line(hoursColStartX, currentY, hoursColStartX, currentY + totalRowHeight);
      // Top border
      doc.line(hoursColStartX, currentY, hoursColStartX + hoursAndTotalWidth, currentY);
      // Right border (for Total value column)
      doc.line(hoursColStartX + hoursAndTotalWidth, currentY, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
      // Bottom border
      doc.line(hoursColStartX, currentY + totalRowHeight, hoursColStartX + hoursAndTotalWidth, currentY + totalRowHeight);
      
      // Draw internal border between Hours and Total columns
      doc.setLineWidth(1); // Thin internal border
      doc.line(totalColStartX, currentY, totalColStartX, currentY + totalRowHeight);

      // "Total" label and value: center horizontal + vertical
      doc.setTextColor(0, 0, 0); // Black text
      const totalVertOffset = Math.max(0, (totalRowHeight - 12) / 2);
      doc.text("Total", hoursColStartX + colWidths[4] / 2, currentY + totalVertOffset + 12, { align: "center" });
      const totalText = calculatedTotalCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      doc.text(totalText, totalColStartX + colWidths[5] / 2, currentY + totalVertOffset + 12, { align: "center" });

      // Save PDF
      const fileName = invoiceHeader?.InvoiceNumber 
        ? `Breakdown_Invoice_${invoiceHeader.InvoiceNumber}.pdf`
        : "Breakdown_of_Professional_Charges.pdf";
      doc.save(fileName);
      alert("Breakdown PDF generated successfully!");
    } catch (error: any) {
      console.error("Error generating breakdown PDF:", error);
      alert(`Error generating PDF: ${error?.message || "Unknown error"}`);
    }
  }

  useEffect(() => {
    // Calculate totals when included timesheets or expenses change
    const duration = includedTimesheets
      .filter((ts) => selectedTimesheetIds.has(ts.TimesheetID))
      .reduce((sum, ts) => sum + (Number(ts.TimeSheet_TimeDuration) || 0), 0);
    
    // Use Cost from merged timesheets instead of separate costs array
    const timesheetCost = includedTimesheets
      .filter((ts) => selectedTimesheetIds.has(ts.TimesheetID))
      .reduce((sum, ts) => sum + (Number(ts.Cost) || 0), 0);
    
    const expensesCost = expenses.reduce((sum, exp) => sum + (Number(exp.Amount) || 0), 0);
    
    setTotalDuration(Number(duration) || 0);
    setTotalCost(Number(timesheetCost + expensesCost - discount) || 0);
  }, [includedTimesheets, expenses, discount, selectedTimesheetIds]);

  async function loadInvoiceData() {
    try {
      setLoading(true);
      setError(null);

      // Load all data in parallel
      const [headerRes, includedRes, costsRes, availableRes, expensesRes] = await Promise.all([
        fetch(`/api/invoices/${invoiceId}?type=header`),
        fetch(`/api/invoices/${invoiceId}?type=included-timesheets`),
        fetch(`/api/invoices/${invoiceId}?type=included-costs`),
        fetch(`/api/invoices/${invoiceId}?type=available-timesheets`),
        fetch(`/api/invoices/${invoiceId}?type=expenses`),
      ]);

      const headerData = await headerRes.json();
      const includedData = await includedRes.json();
      const costsData = await costsRes.json();
      const availableData = await availableRes.json();
      const expensesData = await expensesRes.json();

      if (!headerRes.ok) {
        throw new Error(headerData?.error || "Failed to load invoice header");
      }

      const header = headerData.header;
      setInvoiceHeader(header);
      setInvoiceNumber(header.InvoiceNumber || "");
      setInvoiceDate(header.InvoiceDate ? new Date(header.InvoiceDate).toISOString().slice(0, 10) : "");
      setDiscount(header.Discount || 0);

      // Merge timesheets with costs
      const timesheets = includedData.timesheets || [];
      const costs = costsData.costs || [];
      
      // Create a map of TimesheetID to Cost
      const costsMap = new Map<number, number>();
      costs.forEach((cost: TimesheetCost) => {
        const timesheetId = Number(cost.TimesheetID);
        const costValue = Number(cost.Cost);
        if (!isNaN(timesheetId) && !isNaN(costValue) && costValue > 0) {
          costsMap.set(timesheetId, costValue);
        }
      });
      
      // Add Cost to each timesheet - ensure proper matching
      const mergedTimesheets = timesheets.map((ts: TimesheetRow) => {
        const timesheetId = Number(ts.TimesheetID);
        let costValue = costsMap.get(timesheetId);
        
        // If cost not found in map or is 0, calculate from timesheet data
        if (costValue === undefined || costValue === 0 || isNaN(costValue)) {
          // Calculate cost: Duration * DailyRating
          const duration = Number(ts.TimeSheet_TimeDuration) || 0;
          const rating = Number(ts.DailyRating) || 0;
          costValue = duration * rating;
        }
        
        return {
          ...ts,
          Cost: costValue !== undefined && !isNaN(costValue) ? costValue : 0,
        };
      });
      
      setIncludedTimesheets(mergedTimesheets);
      setIncludedCosts(costs);
      setAvailableTimesheets(availableData.timesheets || []);
      setExpenses(expensesData.expenses || []);

      // Select all included timesheets by default
      const includedIds = new Set<number>(mergedTimesheets.map((ts: TimesheetRow) => ts.TimesheetID));
      setSelectedTimesheetIds(includedIds);
      setInitialSelectedTimesheetIds(new Set(includedIds)); // Store initial selection
      
      // Store original data for change tracking
      setOriginalData({
        invoiceNumber: header.InvoiceNumber || "",
        invoiceDate: header.InvoiceDate ? new Date(header.InvoiceDate).toISOString().slice(0, 10) : "",
        discount: header.Discount || 0,
        selectedTimesheetIds: new Set(includedIds),
        expenses: expensesData.expenses || [],
      });
    } catch (err: any) {
      setError(err?.message || "Failed to load invoice data");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const timesheetIds = Array.from(selectedTimesheetIds);

      // Update invoice
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: invoiceDate,
          timesheetIds,
          expenses,
          totalCost,
          discountValue: discount,
          currencyId: invoiceHeader?.CurrencyID || 83,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to update invoice");
      }

      // Find timesheets that were unselected (were in initial selection but not in current selection)
      const unselectedTimesheetIds = Array.from(initialSelectedTimesheetIds).filter(
        (id) => !selectedTimesheetIds.has(id)
      );

      // Update billing status for unselected timesheets to "Not Billed"
      if (unselectedTimesheetIds.length > 0) {
        const notBilledStatus = billingStatuses.find(
          (status) =>
            status.label.toLowerCase().includes("not") &&
            (status.label.toLowerCase().includes("billed") || status.label.toLowerCase().includes("unbilled"))
        );

        if (notBilledStatus) {
          const updatePromises = unselectedTimesheetIds.map(async (timesheetId) => {
            try {
              // Find the timesheet in includedTimesheets to get its data
              const timesheet = includedTimesheets.find((ts) => ts.TimesheetID === timesheetId);
              if (!timesheet) return;

              // Get the actual timesheet data from API
              const timesheetRes = await fetch(`/api/timesheets/${timesheetId}`);
              if (!timesheetRes.ok) {
                throw new Error("Failed to fetch timesheet data");
              }
              const timesheetData = await timesheetRes.json();
              const ts = timesheetData.timesheet;
              
              if (!ts) {
                console.warn(`Timesheet data not found for ID ${timesheetId}`);
                return;
              }

              const userId = ts.userId || ts.usersId;
              if (!userId) {
                console.warn(`User ID not found for timesheet ${timesheetId}`);
                return;
              }

              // Format date properly
              let formattedDate = ts.date;
              if (formattedDate && formattedDate.includes("T")) {
                formattedDate = formattedDate.replace("T", " ") + ":00";
              } else if (formattedDate) {
                formattedDate = formattedDate + " 00:00:00";
              } else {
                formattedDate = new Date(timesheet.TimeSheet_Date).toISOString().slice(0, 16).replace("T", " ") + ":00";
              }

              // Update timesheet billing status to "Not Billed"
              const updateRes = await fetch(`/api/timesheets/${timesheetId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  date: formattedDate,
                  userId: userId,
                  clientId: ts.clientId || invoiceHeader?.ClientID || null,
                  matterId: ts.matterId || invoiceHeader?.MatterID || null,
                  activityId: ts.activityId || 1,
                  timeDuration: ts.timeDuration || timesheet.TimeSheet_TimeDuration || 0,
                  hours: ts.hours || timesheet.TimeSheet_TimeDuration || 0,
                  cost: ts.cost || timesheet.DailyRating || 0,
                  timeSheetStatusId: ts.timeSheetStatusId || null,
                  comments: ts.comments || timesheet.TimeSheet_Comments || "",
                  active: ts.active !== undefined ? ts.active : true,
                  attName: ts.attName || null,
                  billingStatusId: notBilledStatus.value,
                }),
              });

              if (!updateRes.ok) {
                const errorData = await updateRes.json();
                throw new Error(errorData?.error || "Failed to update billing status");
              }
            } catch (error: any) {
              console.error(`Error updating billing status for timesheet ${timesheetId}:`, error);
              // Continue with other updates even if one fails
            }
          });

          await Promise.all(updatePromises);
        }
      }

      setSuccess("Invoice updated successfully!");
      
      // Show toast notification
      setToastMessage("Invoice updated successfully!");
      setShowToast(true);
      setTimeout(() => {
        setShowToast(false);
      }, 3000);
      
      // Reload data to reflect changes
      await loadInvoiceData();
      
      // Update original data after successful save
      setOriginalData({
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate: invoiceDate,
        discount: discount,
        selectedTimesheetIds: new Set(selectedTimesheetIds),
        expenses: [...expenses],
      });
    } catch (err: any) {
      setError(err?.message || "Failed to save invoice");
    } finally {
      setSaving(false);
    }
  }

  function handleToggleTimesheet(timesheetId: number) {
    setSelectedTimesheetIds((prev) => {
      const next = new Set(prev);
      if (next.has(timesheetId)) {
        next.delete(timesheetId);
      } else {
        next.add(timesheetId);
      }
      return next;
    });
  }

  function handleAddTimesheet(timesheet: TimesheetRow) {
    // Add to included timesheets
    setIncludedTimesheets((prev) => [...prev, timesheet]);
    // Select it
    setSelectedTimesheetIds((prev) => new Set([...prev, timesheet.TimesheetID]));
    // Remove from available
    setAvailableTimesheets((prev) => prev.filter((ts) => ts.TimesheetID !== timesheet.TimesheetID));
  }

  function handleRemoveTimesheet(timesheetId: number) {
    const timesheet = includedTimesheets.find((ts) => ts.TimesheetID === timesheetId);
    if (timesheet) {
      // Remove from selected
      setSelectedTimesheetIds((prev) => {
        const next = new Set(prev);
        next.delete(timesheetId);
        return next;
      });
      // Remove from included
      setIncludedTimesheets((prev) => prev.filter((ts) => ts.TimesheetID !== timesheetId));
      // Add back to available
      setAvailableTimesheets((prev) => [...prev, timesheet]);
    }
  }

  function handleAddExpense() {
    setExpenses((prev) => [...prev, { ExpenseName: "", Amount: 0 }]);
  }

  function handleRemoveExpense(index: number) {
    setExpenses((prev) => prev.filter((_, i) => i !== index));
  }

  function handleExpenseChange(index: number, field: "ExpenseName" | "Amount", value: string | number) {
    setExpenses((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  }

  // Invoice Header columns
  const headerColumns = [
    { key: "ID" as keyof InvoiceHeader, label: "ID", type: "number" as const },
    { key: "InvoiceNumber" as keyof InvoiceHeader, label: "InvoiceNumber", type: "text" as const },
    { key: "InvoiceDate" as keyof InvoiceHeader, label: "InvoiceDate", type: "text" as const },
    { key: "ClientName" as keyof InvoiceHeader, label: "ClientName", type: "text" as const },
    { key: "MatterName" as keyof InvoiceHeader, label: "MatterName", type: "text" as const },
    { key: "MatterCode" as keyof InvoiceHeader, label: "MatterCode", type: "text" as const },
    { key: "Discount" as keyof InvoiceHeader, label: "Discount", type: "number" as const },
    { key: "CurrencyID" as keyof InvoiceHeader, label: "CurrencyID", type: "number" as const },
    { key: "Currency" as keyof InvoiceHeader, label: "Currency", type: "text" as const },
    { key: "CurrencySymbol" as keyof InvoiceHeader, label: "CurrencySymbol", type: "text" as const },
    { key: "ExchangeRate" as keyof InvoiceHeader, label: "ExchangeRate", type: "number" as const },
    { key: "ClientID" as keyof InvoiceHeader, label: "ClientID", type: "number" as const },
  ];

  const headerRows = invoiceHeader ? [invoiceHeader] : [];

  // Included Timesheets columns (merged with Cost)
  const includedTimesheetColumns = [
    { key: "selected" as any, label: "", type: "check" as const, exportable: false },
    { key: "TimesheetID" as keyof TimesheetRow, label: "TimesheetID", type: "number" as const },
    { key: "TimeSheet_Date" as keyof TimesheetRow, label: "Date", type: "text" as const },
    { key: "TimeSheet_TimeDuration" as keyof TimesheetRow, label: "Duration", type: "number" as const },
    { key: "TimeSheet_Comments" as keyof TimesheetRow, label: "Comments", type: "text" as const },
    { key: "Clients_ClientName" as keyof TimesheetRow, label: "Client Name", type: "text" as const },
    { key: "Matters_Name" as keyof TimesheetRow, label: "Matters Name", type: "text" as const },
    { key: "Matters_MatterCode" as keyof TimesheetRow, label: "MatterCode", type: "text" as const },
    { key: "Users_DisplayName" as keyof TimesheetRow, label: "Attorney", type: "text" as const },
    { key: "DailyRating" as keyof TimesheetRow, label: "Rating", type: "number" as const },
    { key: "Cost" as keyof TimesheetRow, label: "Cost", type: "number" as const },
  ];

  // Included Costs columns
  const includedCostsColumns = [
    { key: "InvoiceDetailID" as keyof TimesheetCost, label: "InvoiceDetailID", type: "number" as const },
    { key: "TimesheetID" as keyof TimesheetCost, label: "TimesheetID", type: "number" as const },
    { key: "Cost" as keyof TimesheetCost, label: "Cost", type: "number" as const },
  ];

  // Available Timesheets columns (same as included)
  const availableTimesheetColumns = includedTimesheetColumns;

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-sm text-zinc-600">Loading invoice data...</p>
      </div>
    );
  }

  if (error && !invoiceHeader) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <p className="text-sm text-red-700 mb-4">{error}</p>
          <button
            onClick={() => router.back()}
            className="rounded bg-red-900 px-4 py-2 text-sm text-white hover:bg-red-800"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Toast Notification */}
      {showToast && (
        <>
          <style>{`
            @keyframes slideInRight {
              from {
                transform: translateX(100%);
                opacity: 0;
              }
              to {
                transform: translateX(0);
                opacity: 1;
              }
            }
          `}</style>
          <div 
            className="fixed top-4 right-4 z-50"
            style={{
              animation: "slideInRight 0.3s ease-out",
            }}
          >
            <div className="rounded-lg bg-green-600 text-white px-6 py-3 shadow-lg flex items-center gap-3 min-w-[300px]">
              <svg
                className="w-5 h-5 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <span className="text-sm font-medium">{toastMessage}</span>
              <button
                onClick={() => setShowToast(false)}
                className="ml-auto text-white hover:text-green-200"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">Edit Invoice</h1>
        <button
          onClick={() => router.back()}
          className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          Back
        </button>
      </div>

      {/* Success/Error Messages */}
      {success && (
        <div className="rounded bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}
      {error && (
        <div className="rounded bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Invoice Header Table */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-200 px-4 py-3">
          <h2 className="text-base font-semibold text-zinc-900">Invoice Header</h2>
        </div>
        <div className="p-4">
          <DataTable
            columns={headerColumns}
            rows={headerRows}
            pageSize={10}
          />
        </div>
      </section>

      {/* Editable Invoice Fields */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm p-4">
        <h2 className="text-base font-semibold text-zinc-900 mb-4">Invoice Details</h2>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Invoice Number</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              disabled
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm bg-zinc-50 text-zinc-500 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Invoice Date</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              disabled
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm bg-zinc-50 text-zinc-500 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Discount</label>
            <input
              type="number"
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
              disabled
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm bg-zinc-50 text-zinc-500 cursor-not-allowed"
            />
          </div>
        </div>
      </section>

      {/* Total Durations and Total Cost */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm p-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-900">Total Durations:</span>
            <span className="text-zinc-700">{(Number(totalDuration) || 0).toFixed(2)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-900">Total Cost:</span>
            <span className="text-zinc-700">{(Number(totalCost) || 0).toFixed(2)}</span>
          </div>
        </div>
      </section>

      {/* Full Details of Included Timesheets */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-200 px-4 py-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">Full Details of Included Timesheets</h2>
          <button
            onClick={generateBreakdownPDF}
            disabled={selectedTimesheetIds.size === 0}
            className="rounded border-2 border-red-900 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
            title={selectedTimesheetIds.size === 0 ? "Please select at least one timesheet" : "Print breakdown PDF for selected timesheets"}
          >
            Print Breakdown
          </button>
        </div>
        <div className="p-4">
          <DataTable
            columns={includedTimesheetColumns as any}
            rows={includedTimesheets}
            pageSize={10}
            renderCell={({ row, column }) => {
              const columnKey = column.key as string;
              if (columnKey === "selected") {
                return (
                  <input
                    type="checkbox"
                    checked={selectedTimesheetIds.has((row as TimesheetRow).TimesheetID)}
                    onChange={() => handleToggleTimesheet((row as TimesheetRow).TimesheetID)}
                    className="rounded border-zinc-300"
                  />
                );
              }
              if (column.key === "TimeSheet_Date") {
                return new Date((row as TimesheetRow).TimeSheet_Date).toLocaleDateString("en-GB");
              }
              if (column.key === "Cost") {
                const cost = Number((row as TimesheetRow).Cost) || 0;
                return cost.toFixed(2);
              }
              return null;
            }}
          />
        </div>
      </section>

      {/* Available Timesheets Not Yet Invoiced */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-200 px-4 py-3">
          <h2 className="text-base font-semibold text-zinc-900">Available Timesheets Not Yet Invoiced</h2>
        </div>
        <div className="p-4">
          <DataTable
            columns={availableTimesheetColumns}
            rows={availableTimesheets}
            pageSize={10}
            renderCell={({ row, column }) => {
              if (column.key === "TimeSheet_Date") {
                return new Date(row.TimeSheet_Date).toLocaleDateString("en-GB");
              }
              return null;
            }}
            onRowClick={(row) => handleAddTimesheet(row as TimesheetRow)}
          />
        </div>
      </section>

      {/* Expenses Section */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-200 px-4 py-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">Expenses</h2>
          <button
            onClick={handleAddExpense}
            className="rounded bg-red-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
          >
            Add Expense
          </button>
        </div>
        <div className="p-4">
          {expenses.length === 0 ? (
            <p className="text-sm text-zinc-500">No expenses added</p>
          ) : (
            <div className="space-y-2">
              {expenses.map((expense, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Expense Name"
                    value={expense.ExpenseName}
                    onChange={(e) => handleExpenseChange(index, "ExpenseName", e.target.value)}
                    className="flex-1 rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    value={expense.Amount}
                    onChange={(e) => handleExpenseChange(index, "Amount", parseFloat(e.target.value) || 0)}
                    className="w-32 rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  />
                  <button
                    onClick={() => handleRemoveExpense(index)}
                    className="rounded bg-red-900 px-3 py-2 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Invoice Layout - Same as before */}
      <InvoiceLayout
        invoiceHeader={invoiceHeader}
        invoiceNumber={invoiceNumber}
        invoiceDate={invoiceDate}
        totalCost={totalCost}
        totalDuration={totalDuration}
      />

      {/* Action Buttons */}
      <div className="flex justify-end gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded bg-red-900 px-6 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? "Saving..." : "Save Updates"}
        </button>
        <button
          onClick={generateInvoicePDF}
          disabled={hasUnsavedChanges}
          className="rounded border-2 border-red-900 bg-white px-6 py-2 text-sm font-medium text-red-900 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
          title={hasUnsavedChanges ? "Please save changes before printing, or print will use original data" : ""}
        >
          {hasUnsavedChanges ? "Print Invoice (Original Data)" : "Print Invoice"}
        </button>
      </div>
    </div>
  );
}

// Invoice Layout Component (same as before)
function InvoiceLayout({
  invoiceHeader,
  invoiceNumber,
  invoiceDate,
  totalCost,
  totalDuration,
}: {
  invoiceHeader: InvoiceHeader | null;
  invoiceNumber: string;
  invoiceDate: string;
  totalCost: number;
  totalDuration: number;
}) {
  if (!invoiceHeader) return null;

  return (
    <section className="mt-6 bg-white p-8" style={{ fontFamily: 'Helvetica, Arial, sans-serif', width: '210mm', minHeight: '297mm', margin: '0 auto', padding: '20mm' }}>
      {/* Header with Logo and Title */}
      <div className="mb-8">
        {/* Logo on first row - right aligned */}
        <div className="flex justify-end mb-4">
          <img
            src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s"
            alt="Firm logo"
            style={{ height: '50px', width: 'auto' }}
          />
        </div>
        
        {/* Title on second row - centered with underline */}
        <div className="text-center">
          <h2 className="font-bold text-zinc-900 mb-1" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 'bold' }}>
            Note of Professional Charges
          </h2>
          <div className="border-b border-zinc-900 mx-auto" style={{ width: '280px', marginTop: '3px' }}></div>
        </div>
      </div>

      {/* Client Details Section */}
      <div className="mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt' }}>
        <div className="space-y-3">
          <div className="flex items-start">
            <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Client:</span>
            <span className="text-zinc-900">{invoiceHeader.ClientName}</span>
          </div>
          <div className="flex items-start">
            <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>File No.:</span>
            <span className="text-zinc-900">{invoiceHeader.MatterCode}</span>
          </div>
          <div className="flex items-start">
            <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Invoice No.:</span>
            <span className="text-zinc-900">{invoiceNumber || invoiceHeader.InvoiceNumber}</span>
          </div>
          <div className="flex items-start">
            <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Re:</span>
            <span className="text-zinc-900">{invoiceHeader.MatterName}</span>
          </div>
          <div className="flex items-start">
            <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Date:</span>
            <span className="text-zinc-900" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}>
              {invoiceDate ? new Date(invoiceDate).toLocaleDateString("en-GB") : new Date(invoiceHeader.InvoiceDate).toLocaleDateString("en-GB")}
            </span>
          </div>
        </div>
      </div>

      {/* Charges Summary Table */}
      <div className="mb-6">
        <table className="w-full border-collapse" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt', border: '1px solid #000' }}>
          <thead>
            <tr style={{ backgroundColor: '#e5e5e5' }}>
              <th className="px-4 py-2 text-left font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                Description
              </th>
              <th className="px-4 py-2 text-right font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                Amount in U.S. Dollars
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-4 py-2 text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                Professional Charges (as per attached breakdown)
              </td>
              <td className="px-4 py-2 text-right text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                {(Number(totalCost) || 0).toFixed(2)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#b4b4b4' }}>
              <td className="px-4 py-2 font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                Total
              </td>
              <td className="px-4 py-2 text-right font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                {(Number(totalCost) || 0).toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Total Amount Due in Words */}
      <div className="mb-6" style={{ fontFamily: 'Times New Roman, serif', fontSize: '14pt' }}>
        <p className="text-zinc-900" style={{ lineHeight: '1.5' }}>
          <span className="font-bold">Total Amount Due:</span> <span className="font-normal">{convertAmountToWords(Number(totalCost) || 0)}</span>
        </p>
      </div>

      {/* Method of Payment Section */}
      <div style={{ fontFamily: 'Times New Roman, serif', fontSize: '14pt', lineHeight: '1.3' }}>
        <p className="font-bold text-zinc-900 mb-2">Method of Payment:</p>
        <div style={{ fontSize: '14pt', lineHeight: '1.3' }}>
          <p className="text-zinc-900" style={{ marginBottom: '8px' }}>
            Kindly arrange for the transfer of the amount to our bank account with the Capital Bank of Jordan with the following particulars :
          </p>
          <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS</p>
          <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>ACCOUNT NO.: 02103/224332/00</p>
          <p className="text-zinc-900" style={{ marginBottom: '4px' }}>CAPITAL BANK OF JORDAN</p>
          <p className="font-bold text-zinc-900" style={{ marginBottom: '12px' }}>SWIFT CODE : EFBKJOAM</p>
          <div style={{ marginLeft: '20px', marginTop: '8px' }}>
            <p className="font-bold text-zinc-900" style={{ marginBottom: '4px' }}>CORRESPONDING BANK:</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>BANK OF NEW YORK</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>HEAD OFFICE</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>48 WALL STREET</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>NEW YORK, NEW YORK 10286</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>ACC. NO. 8900331305</p>
            <p className="text-zinc-900" style={{ marginBottom: '2px' }}>Swift Code: IRVTUS3N</p>
            <p className="text-zinc-900" style={{ marginBottom: '8px' }}>ABA No. 021000018</p>
          </div>
          <p className="font-bold text-zinc-900" style={{ marginTop: '12px' }}>
            (PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)
          </p>
        </div>
      </div>
    </section>
  );
}
