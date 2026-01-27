"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/presentation/components/DataTable";
import { SearchableSelect } from "@/presentation/components/SearchableSelect";
import { MultiSelect } from "@/presentation/components/MultiSelect";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  AttorneyOption,
  ClientOption,
  MatterOption,
} from "@/application/usecases/ratings";
import type {
  TimeSheetStatusOption,
  BillingStatusOption,
} from "@/application/usecases/timesheets";
import type {
  TimesheetReportRow,
  ReportSummary,
  InvoiceRow,
} from "@/application/usecases/reports";

type TableRow = {
  id: number;
  timeSheetDate: string;
  clientName: string;
  matterName: string;
  attorney: string;
  rating: number;
  timeDuration: number;
  comments: string;
  billingStatus: string;
  actions?: string;
  saveDiscard?: string;
  total?: number;
};

const columns = [
  { key: "timeSheetDate", label: "TimeSheetDate", type: "text" as const },
  { key: "attorney", label: "Attorney", type: "text" as const },
  { key: "comments", label: "Description", type: "text" as const },
  { key: "rating", label: "Rating", type: "number" as const },
  { key: "timeDuration", label: "TimeDuration", type: "number" as const },
  { key: "total", label: "Total", type: "number" as const },
  { key: "id", label: "ID", type: "number" as const },
  { key: "saveDiscard", label: "Save / Discard", type: "action" as const },
  { key: "billingStatus", label: "BillingStatus", type: "text" as const },
] as const;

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
  return `U.S. Dollars ${dollarWords || "Zero"} & ${centsStr}/100.`;
}

export default function ReportsPage() {
  const router = useRouter();
  const [reportRows, setReportRows] = useState<TimesheetReportRow[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [timeSheetStatuses, setTimeSheetStatuses] = useState<TimeSheetStatusOption[]>([]);
  const [billingStatuses, setBillingStatuses] = useState<BillingStatusOption[]>([]);

  // Filters
  const [selectedAttorney, setSelectedAttorney] = useState<string>("");
  const [selectedClients, setSelectedClients] = useState<(string | number)[]>([]);
  const [selectedMatters, setSelectedMatters] = useState<(string | number)[]>([]);
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [fullPeriod, setFullPeriod] = useState<boolean>(true);
  const [selectedBillingStatus, setSelectedBillingStatus] = useState<string>("");
  const [selectedTimeSheetStatus, setSelectedTimeSheetStatus] = useState<string>("");

  // Invoice fields
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [fileNumber, setFileNumber] = useState<string>("");
  const [reField, setReField] = useState<string>("");
  const [invoiceTotalDuration, setInvoiceTotalDuration] = useState<number>(0);
  const [invoiceTotalCost, setInvoiceTotalCost] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInvoices, setShowInvoices] = useState(false);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [showBreakdownTable, setShowBreakdownTable] = useState(false);
  const [showPrintedInvoices, setShowPrintedInvoices] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("");
  const [editingRows, setEditingRows] = useState<Set<number>>(new Set());
  const [billingStatusChanges, setBillingStatusChanges] = useState<Record<number, string>>({});
  const [originalBillingStatuses, setOriginalBillingStatuses] = useState<Record<number, string>>({});

  async function loadOptions() {
    try {
      const [attorneysRes, clientsRes, statusesRes, billingRes] = await Promise.all([
        fetch("/api/ratings?type=attorneys"),
        fetch("/api/ratings?type=clients"),
        fetch("/api/timesheets?type=timeSheetStatuses"),
        fetch("/api/timesheets?type=billingStatuses"),
      ]);

      const attorneysData = await attorneysRes.json();
      const clientsData = await clientsRes.json();
      const statusesData = await statusesRes.json();
      const billingData = await billingRes.json();

      if (attorneysRes.ok) setAttorneys(attorneysData.attorneys);
      if (clientsRes.ok) setClients(clientsData.clients);
      if (statusesRes.ok) setTimeSheetStatuses(statusesData.timeSheetStatuses || []);
      if (billingRes.ok) setBillingStatuses(billingData.billingStatuses || []);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  }

  async function loadMatters(clientIds?: number[]) {
    try {
      if (clientIds && clientIds.length > 0) {
        // Load matters for selected clients
        const allMatters: MatterOption[] = [];
        for (const clientId of clientIds) {
          const res = await fetch(`/api/ratings?type=matters&clientId=${clientId}`);
          const data = await res.json();
          if (res.ok && data.matters) {
            allMatters.push(...data.matters);
          }
        }
        // Remove duplicates
        const uniqueMatters = Array.from(
          new Map(allMatters.map((m) => [m.code, m])).values()
        );
        setMatters(uniqueMatters);
      } else {
        const res = await fetch("/api/ratings?type=matters");
        const data = await res.json();
        if (res.ok) setMatters(data.matters || []);
      }
    } catch (err) {
      console.error("Failed to load matters", err);
    }
  }

  async function loadReport() {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (selectedAttorney) params.append("usersList", selectedAttorney);
      if (selectedClients.length > 0) {
        params.append("clientsList", selectedClients.join(","));
      }
      if (selectedMatters.length > 0) {
        params.append("mattersList", selectedMatters.join(","));
      }
      if (!fullPeriod) {
        if (dateFrom) params.append("dateFrom", dateFrom);
        if (dateTo) params.append("dateTo", dateTo);
      }
      params.append("fullPeriod", fullPeriod ? "true" : "false");
      if (selectedBillingStatus) {
        params.append("billingStatus", selectedBillingStatus);
      }
      if (selectedTimeSheetStatus) {
        params.append("timeSheetStatus", selectedTimeSheetStatus);
      }

      // Load report data
      const reportRes = await fetch(`/api/reports?${params.toString()}`);
      const reportData = await reportRes.json();

      if (!reportRes.ok) {
        throw new Error(reportData?.error || "Failed to load report");
      }

      setReportRows(reportData.report || []);

      // Load summary
      params.append("type", "summary");
      const summaryRes = await fetch(`/api/reports?${params.toString()}`);
      const summaryData = await summaryRes.json();

      if (summaryRes.ok) {
        setSummary(summaryData.summary);
      }
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    if (selectedClients.length > 0) {
      loadMatters(selectedClients.map(Number));
    } else {
      loadMatters();
    }
  }, [selectedClients]);

  const rows: TableRow[] = useMemo(() => {
    return reportRows.map((row) => {
      const total = (row.rating || 0) * (row.timeDuration || 0);
      return {
        id: row.id,
        timeSheetDate: row.timeSheetDate
          ? new Date(row.timeSheetDate).toLocaleDateString("en-GB")
          : "",
        clientName: row.clientName,
        matterName: row.matterName,
        attorney: row.displayName,
        rating: row.rating,
        timeDuration: row.timeDuration,
        comments: row.comments,
        billingStatus: billingStatusChanges[row.id] !== undefined 
          ? billingStatusChanges[row.id] 
          : row.billingStatus || "",
        total: total,
      };
    });
  }, [reportRows, billingStatusChanges]);

  const totalDuration = summary?.totalDuration || 0;
  const totalCost = summary?.totalAmount || 0;

  // Check if at least one filter is selected
  const hasFilter = useMemo(() => {
    return (
      selectedAttorney !== "" ||
      selectedClients.length > 0 ||
      selectedMatters.length > 0 ||
      selectedBillingStatus !== "" ||
      selectedTimeSheetStatus !== "" ||
      (!fullPeriod && (dateFrom !== "" || dateTo !== ""))
    );
  }, [
    selectedAttorney,
    selectedClients,
    selectedMatters,
    selectedBillingStatus,
    selectedTimeSheetStatus,
    fullPeriod,
    dateFrom,
    dateTo,
  ]);

  // Get unique client names for invoice
  const clientNames = useMemo(() => {
    const uniqueClients = Array.from(
      new Set(reportRows.map((r) => r.clientName).filter(Boolean))
    );
    return uniqueClients.join(", ");
  }, [reportRows]);

  // Get matter code for invoice
  const matterCode = useMemo(() => {
    if (reportRows.length > 0) {
      return reportRows[0].matterCode || "";
    }
    return "";
  }, [reportRows]);

  // Get matter name for invoice
  const matterName = useMemo(() => {
    if (reportRows.length > 0) {
      return reportRows[0].matterName || "";
    }
    return "";
  }, [reportRows]);

  async function handlePrintedInvoice() {
    // Show printed invoices table only, hide all other tables
    await loadInvoices();
    setShowPrintedInvoices(true);
    setShowInvoices(false);
    setShowBreakdownTable(false);
    setActiveTab("printed");
  }

  async function generateInvoicePDF() {
    const cost = invoiceTotalCost || totalCost; // Use invoiceTotalCost if set, otherwise totalCost
    try {
      // Create PDF document
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;
      let currentY = 40;

      // Add logo in top right - above title
      const logoUrl =
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          const imageWidth = 80;
          const imageHeight = 50;
          const xPosition = pageWidth - imageWidth - leftMargin;
          const logoY = currentY; // Logo at top
          doc.addImage(logoBase64, "PNG", xPosition, logoY, imageWidth, imageHeight);
        }
      } catch (error) {
        console.error("Error loading logo:", error);
      }

      // Title: "Note of Professional Charges" (centered, bold, with underline) - below logo
      currentY = 100; // Position title below logo
      doc.setFontSize(11);
      doc.setFont("Helvetica", "bold");
      const title = "Note of Professional Charges";
      const titleWidth = doc.getTextWidth(title);
      const titleX = (pageWidth - titleWidth) / 2;
      doc.text(title, titleX, currentY);
      // Underline
      doc.setLineWidth(0.5);
      doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

      // Client Details Section
      currentY = 130;
      doc.setFontSize(11);
      const midX = 150;

      const clientDetails = [
        {
          label: "Client:",
          value: clientNames || reportRows[0]?.clientName || "-",
        },
        {
          label: "File No.:",
          value: fileNumber || reportRows[0]?.matterCode || "-",
        },
        {
          label: "Invoice No.:",
          value: invoiceNumber || "-",
        },
        {
          label: "Re:",
          value: reField || reportRows[0]?.matterName || "-",
        },
        {
          label: "Date:",
          value: new Date().toLocaleDateString("en-GB"),
        },
      ];

      clientDetails.forEach((item, i) => {
        doc.setFont("Helvetica", "bold");
        doc.text(item.label, leftMargin, currentY + i * 20);
        doc.setFont("Helvetica", "normal");
        doc.text(item.value || "-", midX, currentY + i * 20);
      });

      // Charges Summary Table
      currentY = currentY + clientDetails.length * 20 + 20;
      const tableStartY = currentY;

      // Table headers
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      const headerHeight = 20;
      const col1Width = 350;
      const col2Width = 150;
      const tableWidth = col1Width + col2Width;
      const tableStartX = (pageWidth - tableWidth) / 2;

      // Header row (light gray background)
      doc.setFillColor(230, 230, 230);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
      doc.setDrawColor(0, 0, 0);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight);

      // Header text (centered)
      const descHeaderX = tableStartX + col1Width / 2;
      const amountHeaderX = tableStartX + col1Width + col2Width / 2;
      doc.text("Description", descHeaderX, currentY + 14);
      doc.text("Amount in U.S. Dollars", amountHeaderX, currentY + 14);

      // Draw vertical line
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + headerHeight
      );

      // Body row
      currentY += headerHeight;
      doc.setFont("Helvetica", "normal");
      const bodyHeight = 20;
      doc.rect(tableStartX, currentY, tableWidth, bodyHeight);
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + bodyHeight
      );

      doc.text(
        "Professional Charges (as per attached breakdown)",
        tableStartX + 8,
        currentY + 14
      );
      const bodyAmountText = cost.toFixed(2);
      const bodyAmountX = tableStartX + col1Width + col2Width - 8;
      doc.text(bodyAmountText, bodyAmountX, currentY + 14);

      // Total row (darker gray background)
      currentY += bodyHeight;
      doc.setFillColor(180, 180, 180);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight, "F");
      doc.setDrawColor(0, 0, 0);
      doc.rect(tableStartX, currentY, tableWidth, headerHeight);
      doc.line(
        tableStartX + col1Width,
        currentY,
        tableStartX + col1Width,
        currentY + headerHeight
      );

      doc.setFont("Helvetica", "bold");
      doc.text("Total", tableStartX + 8, currentY + 14);
      const totalAmountText = cost.toFixed(2);
      const totalAmountX = tableStartX + col1Width + col2Width - 8;
      doc.text(totalAmountText, totalAmountX, currentY + 14);

      // Total Amount Due in Words
      currentY = currentY + headerHeight + 30;
      doc.setFont("Times New Roman", "bold");
      doc.setFontSize(14);
      const amountInWords = convertAmountToWords(cost);
      doc.text("Total Amount Due:", leftMargin, currentY);
      doc.setFont("Times New Roman", "normal");
      doc.text(amountInWords, leftMargin + 150, currentY);

      // Method of Payment Section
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
        "ACCOUNT NO.: 0123/012432/00",
        "CAPITAL BANK OF JORDAN",
        "SWIFT CODE : EFBKJOAM",
        "",
        "                 CORRESPONDING BANK:",
        "                 BANK OF NEW YORK",
        "                 HEAD OFFICE",
        "                 48 WALL STREET",
        "                 NEW YORK, NEW YORK 10286",
        "                 ACC. NO. 890031305",
        "                 SWIFT CODE: IRVTUS3N",
        "                 ABA No. 021000018",
        "",
        "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
      ];

      const boldLines = new Set([
        "ACCOUNT NAME: ALI SHARIF ZU'BI ADVOCATES & LEGAL CONSULTANTS",
        "ACCOUNT NO.: 0123/012432/00",
        "CAPITAL BANK OF JORDAN",
        "SWIFT CODE : EFBKJOAM",
        "                 CORRESPONDING BANK:",
        "(PLEASE INSERT COMPANY NAME AND INVOICE NUMBER FOR IDENTIFICATION PURPOSES)",
      ]);

      const lineSpacing = 18;
      paymentText.forEach((line) => {
        if (currentY > pageHeight - 40) {
          doc.addPage();
          currentY = 40;
        }

        const isBold = boldLines.has(line.trim());
        doc.setFont("Times New Roman", isBold ? "bold" : "normal");
        doc.text(line, leftMargin, currentY);
        currentY += lineSpacing;
      });

      // Save PDF
      doc.save(`Invoice_${invoiceNumber}.pdf`);
      alert("Invoice PDF generated successfully!");
    } catch (error: any) {
      console.error("Error generating invoice PDF:", error);
      alert(`Error generating PDF: ${error?.message || "Unknown error"}`);
    }
  }

  async function loadInvoices() {
    try {
      setInvoicesLoading(true);
      setError(null);

      const res = await fetch("/api/reports?type=invoices");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load invoices");
      }

      setInvoices(data.invoices || []);
      setShowInvoices(true);
    } catch (err: any) {
      setError(err?.message || "Failed to load invoices");
    } finally {
      setInvoicesLoading(false);
    }
  }

  async function handleViewInvoices() {
    // Load report data if not already loaded
    if (reportRows.length === 0) {
      if (!hasFilter) {
        alert("Please select at least one filter first");
        return;
      }
      await loadReport();
    }
    
    // Calculate totals from reportRows
    const calculatedTotalDuration = reportRows.reduce((sum, row) => sum + (row.timeDuration || 0), 0);
    const calculatedTotalCost = reportRows.reduce((sum, row) => sum + ((row.rating || 0) * (row.timeDuration || 0)), 0);
    
    // Initialize invoice totals from calculated values or summary
    setInvoiceTotalDuration(calculatedTotalDuration || summary?.totalDuration || 0);
    setInvoiceTotalCost(calculatedTotalCost || summary?.totalAmount || 0);
    
    // Show invoices table and invoice section, hide all other tables
    await loadInvoices();
    setShowInvoices(true);
    setShowBreakdownTable(false);
    setShowPrintedInvoices(false);
    setActiveTab("view");
  }

  async function handlePrintInvoice() {
    if (!invoiceNumber.trim()) {
      alert("Please enter an invoice number");
      return;
    }

    try {
      // Check for duplicate invoice
      const checkRes = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "checkDuplicate",
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: new Date().toISOString(),
          invoiceMatterId: reportRows[0]?.matterId || 0,
          invoiceClientId: reportRows[0]?.clientId || 0,
          timesheetIds: reportRows.map((r) => r.id),
        }),
      });

      const checkData = await checkRes.json();
      if (checkData.isDuplicate) {
        alert("Duplicate invoice detected. Please use a different invoice number.");
        return;
      }

      // Add invoice to database
      const addRes = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "addInvoice",
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: new Date().toISOString(),
          invoiceMatterId: reportRows[0]?.matterId || 0,
          invoiceClientId: reportRows[0]?.clientId || 0,
          timesheetIds: reportRows.map((r) => r.id),
          totalAmount: invoiceTotalCost,
        }),
      });

      if (!addRes.ok) {
        const errorData = await addRes.json();
        throw new Error(errorData?.error || "Failed to add invoice");
      }

      // Generate PDF
      await generateInvoicePDF();
    } catch (error: any) {
      console.error("Error handling print invoice:", error);
      alert(`Error: ${error?.message || "Unknown error"}`);
    }
  }

  // Convert image URL to base64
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

  async function handleGeneratedReport() {
    // Load data if not already loaded
    if (reportRows.length === 0) {
      if (!hasFilter) {
        alert("Please select at least one filter first");
        return;
      }
      await loadReport();
    }

    // Show breakdown table and hide all other tables
    setShowBreakdownTable(true);
    setShowInvoices(false);
    setShowPrintedInvoices(false);
    setActiveTab("generated");
  }

  async function generateBreakdownPDF() {
    if (reportRows.length === 0) {
      alert("Please load report data first");
      return;
    }

    try {
      // Create PDF document
      const doc = new jsPDF("p", "pt", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftMargin = 40;
      let currentY = 40;

      // Add logo in top left
      const logoUrl =
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s";
      try {
        const logoBase64 = await imageToBase64(logoUrl);
        if (logoBase64) {
          doc.addImage(logoBase64, "PNG", leftMargin, currentY, 80, 50);
        }
      } catch (error) {
        console.error("Error loading logo:", error);
      }

      // Title: "Breakdown of Professional Charges" (centered, bold, with underline)
      currentY = 80;
      doc.setFontSize(11);
      doc.setFont("Helvetica", "bold");
      const title = "Breakdown of Professional Charges";
      const titleWidth = doc.getTextWidth(title);
      const titleX = (pageWidth - titleWidth) / 2;
      doc.text(title, titleX, currentY);
      // Underline
      doc.setLineWidth(0.5);
      doc.line(titleX, currentY + 3, titleX + titleWidth, currentY + 3);

      // Client Info (Titles bold, values normal)
      currentY = 120;
      doc.setFontSize(11);
      doc.setFont("Helvetica", "bold");
      doc.text("Client :", leftMargin, currentY);
      doc.setFont("Helvetica", "normal");
      doc.text(
        `${reportRows[0]?.clientName || "-"}`,
        leftMargin + 110,
        currentY
      );

      currentY = 140;
      doc.setFont("Helvetica", "bold");
      doc.text("Matter :", leftMargin, currentY);
      doc.setFont("Helvetica", "normal");
      doc.text(
        `${reportRows[0]?.matterName || "-"}`,
        leftMargin + 110,
        currentY
      );

      currentY = 160;
      doc.setFont("Helvetica", "bold");
      doc.text("Matter No. :", leftMargin, currentY);
      doc.setFont("Helvetica", "normal");
      doc.text(
        `${reportRows[0]?.matterCode || "-"}`,
        leftMargin + 110,
        currentY
      );

      // Table headers
      currentY = 190;
      const headers = ["Date", "Description", "Lawyer", "Rate in $", "Hours", "Total"];
      const colWidths = [80, 180, 110, 70, 50, 70];
      const padding = 8;
      const totalWidth = colWidths.reduce((a, b) => a + b, 0);
      const startX = (pageWidth - totalWidth) / 2;

      // Draw header row
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      let x = startX;
      headers.forEach((h, i) => {
        doc.rect(x, currentY, colWidths[i], 20);
        const headerLines = doc.splitTextToSize(h, colWidths[i] - padding * 2);
        doc.text(headerLines, x + padding, currentY + 14);
        x += colWidths[i];
      });

      // Table rows
      currentY += 20;
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(11);

      for (let row of reportRows) {
        // Check if we need a new page
        if (currentY > pageHeight - 60) {
          doc.addPage();
          currentY = 40;
        }

        const date = row.timeSheetDate
          ? new Date(row.timeSheetDate).toLocaleDateString("en-GB")
          : "";
        const desc = row.comments || "";
        const lawyer = row.displayName || "";
        const rate = (row.hourlyRating || row.costPerTimeUnit || 0).toFixed(2);
        const hours = (row.timeDuration || 0).toFixed(1);
        const cost = (row.timeSheetCost || row.dailyRating || 0).toFixed(2);

        const rowData = [date, desc, lawyer, rate, hours, cost];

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
          doc.text(lines, x + padding, currentY + 12);
          x += colWidths[i];
        });

        currentY += rowHeight;
      }

      // Total row
      if (currentY > pageHeight - 60) {
        doc.addPage();
        currentY = 40;
      }

      doc.setFont("Helvetica", "bold");
      const totalRowHeight = 20;
      const totalLabelWidth = colWidths.slice(0, 4).reduce((a, b) => a + b, 0);

      // Label cell (merged first 4 columns)
      doc.rect(startX, currentY, totalLabelWidth, totalRowHeight);
      doc.text("Total", startX + padding, currentY + 14);

      // Total hours cell
      let xHours = startX + totalLabelWidth;
      doc.rect(xHours, currentY, colWidths[4], totalRowHeight);
      doc.text(totalDuration.toFixed(1).toString(), xHours + padding, currentY + 14);

      // Total cost cell
      let xTotal = xHours + colWidths[4];
      doc.rect(xTotal, currentY, colWidths[5], totalRowHeight);
      doc.text(
        totalCost.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        xTotal + padding,
        currentY + 14
      );

      // Save PDF
      doc.save("Breakdown_of_Professional_Charges.pdf");
    } catch (error: any) {
      console.error("Error generating PDF:", error);
      alert(`Error generating PDF: ${error?.message || "Unknown error"}`);
    }
  }

  function handleClearFilters() {
    setSelectedAttorney("");
    setSelectedClients([]);
    setSelectedMatters([]);
    setDateFrom("");
    setDateTo("");
    setFullPeriod(true);
    setSelectedBillingStatus("");
    setSelectedTimeSheetStatus("");
    setReportRows([]);
    setSummary(null);
  }

  return (
    <div className="space-y-4">
      {/* Filters Section */}
      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-4 gap-4 mb-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Attorney</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
              ]}
              value={selectedAttorney}
              onChange={setSelectedAttorney}
              placeholder="Select option"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Clients</label>
            <MultiSelect
              options={clients.map((c) => ({ value: c.code, label: c.name }))}
              value={selectedClients}
              onChange={setSelectedClients}
              placeholder="Select option(s)"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Matters</label>
            <MultiSelect
              options={matters.map((m) => ({ value: m.code, label: m.name }))}
              value={selectedMatters}
              onChange={setSelectedMatters}
              placeholder="Select option(s)"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date From</label>
            <input
              type="datetime-local"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              disabled={fullPeriod}
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date To</label>
            <input
              type="datetime-local"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              disabled={fullPeriod}
            />
          </div>

          <div className="space-y-1 flex items-end">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={fullPeriod}
                onChange={(e) => setFullPeriod(e.target.checked)}
                className="rounded border-zinc-300 text-red-800 focus:ring-red-800"
              />
              Full Period
            </label>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Billing Status</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...billingStatuses.map((b) => ({
                  value: String(b.value),
                  label: b.label,
                })),
              ]}
              value={selectedBillingStatus}
              onChange={setSelectedBillingStatus}
              placeholder="Select option"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Time Sheet Status</label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...timeSheetStatuses.map((s) => ({
                  value: String(s.value),
                  label: s.label,
                })),
              ]}
              value={selectedTimeSheetStatus}
              onChange={setSelectedTimeSheetStatus}
              placeholder="Select option"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={handleClearFilters}
            className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
          >
            Clear All Filters
          </button>
        </div>
      </section>

      {/* Tabs Bar */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="flex border-b border-zinc-200">
          <button
            type="button"
            onClick={handlePrintedInvoice}
            disabled={loading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "printed"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            Printed Invoice
          </button>
          <button
            type="button"
            onClick={handleGeneratedReport}
            disabled={loading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "generated"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            Generated Report
          </button>
          <button
            type="button"
            onClick={handleViewInvoices}
            disabled={invoicesLoading}
            className={`px-6 py-3 text-sm font-medium transition-colors ${
              activeTab === "view"
                ? "border-b-2 border-red-900 bg-white text-red-900"
                : "bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            }`}
          >
            View Invoices
          </button>
        </div>
      </section>

      {/* Table Section - Hidden when any other table is shown */}
      {!showBreakdownTable && !showInvoices && !showPrintedInvoices && (
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h2 className="text-base font-semibold text-zinc-900">Time Sheets</h2>
          <button
            type="button"
            onClick={loadReport}
            disabled={loading || !hasFilter}
            className="rounded bg-red-900 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
            title={!hasFilter ? "Please select at least one filter" : ""}
          >
            Get Data
          </button>
        </div>

        {error && (
          <div className="px-4 py-2 bg-red-50 text-red-700 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="px-4 py-8 text-center text-sm text-zinc-600">
            Loading...
          </div>
        ) : (
          <DataTable
            columns={columns as any}
            rows={rows}
            pageSize={50}
            renderCell={({ row, column }) => {
              if (column.key === "actions") {
                return (
                  <button
                    type="button"
                    onClick={() => {
                      router.push(`/main/timesheet/${row.id}`);
                    }}
                    className="rounded bg-red-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Edit Time Sheet
                  </button>
                );
              }
              if (column.key === "saveDiscard") {
                return (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                        alert("Saved successfully");
                      }}
                      className="rounded border border-zinc-300 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                        alert("Discarded changes");
                      }}
                      className="rounded border border-zinc-300 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
                    >
                      Discard
                    </button>
                  </div>
                );
              }
              return null;
            }}
          />
        )}

        {summary && (
          <div className="border-t border-zinc-200 px-4 py-3 bg-zinc-50">
            <div className="flex justify-between text-sm">
              <span className="font-medium text-zinc-700">
                Total Durations: {totalDuration.toFixed(2)}
              </span>
              <span className="font-medium text-zinc-700">
                Total Cost: {totalCost.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Breakdown Table Section - Shown when "Generated Report" is clicked */}
      {showBreakdownTable && reportRows.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">
              Breakdown of Professional Charges
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={generateBreakdownPDF}
                className="rounded border-2 border-red-900 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-50"
              >
                Print
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBreakdownTable(false);
                  setActiveTab("");
                }}
                className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
              >
                Close
              </button>
            </div>
          </div>

          <DataTable
            columns={columns as any}
            rows={rows}
            pageSize={10}
            renderCell={({ row, column }) => {
              if (column.key === "actions") {
                return (
                  <button
                    type="button"
                    onClick={() => {
                      router.push(`/main/timesheet/${row.id}`);
                    }}
                    className="rounded bg-red-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Edit Time Sheet
                  </button>
                );
              }
              if (column.key === "billingStatus") {
                const originalStatus = originalBillingStatuses[row.id] || reportRows.find(r => r.id === row.id)?.billingStatus || "";
                const currentStatus = billingStatusChanges[row.id] !== undefined 
                  ? billingStatusChanges[row.id] 
                  : originalStatus;

                return (
                  <select
                    value={currentStatus}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setBillingStatusChanges((prev) => ({
                        ...prev,
                        [row.id]: newStatus,
                      }));
                      // Store original value if not already stored
                      if (!originalBillingStatuses[row.id]) {
                        setOriginalBillingStatuses((prev) => ({
                          ...prev,
                          [row.id]: originalStatus,
                        }));
                      }
                      // Add to editing rows to enable Save/Discard
                      setEditingRows((prev) => {
                        const next = new Set(prev);
                        next.add(row.id);
                        return next;
                      });
                    }}
                    className="w-full rounded border border-zinc-300 px-2 py-1 text-xs focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  >
                    <option value="">Select status</option>
                    {billingStatuses.map((status) => (
                      <option key={status.value} value={status.label}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                );
              }
              if (column.key === "saveDiscard") {
                const hasChanges = editingRows.has(row.id);
                const isDisabled = !hasChanges;

                return (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const newStatus = billingStatusChanges[row.id];
                          const timesheetRow = reportRows.find(r => r.id === row.id);
                          if (!timesheetRow) return;

                          // Find billing status ID from label
                          const billingStatusOption = billingStatuses.find(
                            (s) => s.label === newStatus
                          );
                          if (!billingStatusOption) {
                            alert("Invalid billing status");
                            return;
                          }

                          // Get the actual userId from the timesheet data
                          const timesheetRes = await fetch(`/api/timesheets/${row.id}`);
                          if (!timesheetRes.ok) {
                            throw new Error("Failed to fetch timesheet data");
                          }
                          const timesheetData = await timesheetRes.json();
                          const userId = timesheetData.timesheet?.userId || timesheetData.timesheet?.usersId;

                          if (!userId) {
                            throw new Error("User ID not found");
                          }

                          // Update timesheet billing status
                          const res = await fetch(`/api/timesheets/${row.id}`, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              date: timesheetRow.timeSheetDate instanceof Date 
                                ? timesheetRow.timeSheetDate.toISOString().slice(0, 16)
                                : new Date(timesheetRow.timeSheetDate).toISOString().slice(0, 16),
                              userId: userId,
                              clientId: timesheetRow.clientId,
                              matterId: timesheetRow.matterId,
                              activityId: timesheetRow.activityId || 1,
                              timeDuration: timesheetRow.timeDuration,
                              hours: timesheetRow.timeSheetHours,
                              cost: timesheetRow.timeSheetCost,
                              timeSheetStatusId: timesheetRow.timeSheetStatusId,
                              comments: timesheetRow.comments,
                              active: timesheetRow.timeSheetIsActive,
                              billingStatusId: billingStatusOption.value,
                            }),
                          });

                          if (!res.ok) {
                            const errorData = await res.json();
                            throw new Error(errorData?.error || "Failed to update billing status");
                          }

                          // Remove from editing rows and clear changes
                          setEditingRows((prev) => {
                            const next = new Set(prev);
                            next.delete(row.id);
                            return next;
                          });
                          setBillingStatusChanges((prev) => {
                            const next = { ...prev };
                            delete next[row.id];
                            return next;
                          });
                          setOriginalBillingStatuses((prev) => {
                            const next = { ...prev };
                            next[row.id] = newStatus;
                            return next;
                          });

                          // Reload report data
                          await loadReport();
                          alert("Billing status updated successfully");
                        } catch (error: any) {
                          console.error("Error saving billing status:", error);
                          alert(`Error: ${error?.message || "Failed to save"}`);
                        }
                      }}
                      disabled={isDisabled}
                      className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                        isDisabled
                          ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        // Restore original value
                        setBillingStatusChanges((prev) => {
                          const next = { ...prev };
                          delete next[row.id];
                          return next;
                        });
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.delete(row.id);
                          return next;
                        });
                      }}
                      disabled={isDisabled}
                      className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                        isDisabled
                          ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      Discard
                    </button>
                  </div>
                );
              }
              return null;
            }}
          />
        </section>
      )}

      {/* Invoice Section - Only shown when "View Invoices" is clicked */}
      {showInvoices && reportRows.length > 0 && (
        <section className="bg-white p-8" style={{ fontFamily: 'Helvetica, Arial, sans-serif', width: '210mm', minHeight: '297mm', margin: '0 auto', padding: '20mm' }}>
          {/* Header with Logo and Title */}
          <div className="relative mb-8" style={{ minHeight: '100px' }}>
            {/* Logo in top right - above title */}
            <div className="absolute top-0 right-0" style={{ zIndex: 10 }}>
              <img
                src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s"
                alt="Firm logo"
                style={{ height: '50px', width: 'auto' }}
              />
            </div>
            
            {/* Title centered with underline - below logo */}
            <div className="text-center" style={{ marginTop: '60px' }}>
              <h2 className="font-bold text-zinc-900 mb-1" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 'bold' }}>
                Note of Professional Charges
              </h2>
              <div className="border-b border-zinc-900 mx-auto" style={{ width: '280px', marginTop: '3px' }}></div>
            </div>
          </div>

          {/* Client Details Section - Left aligned, single column */}
          <div className="mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt' }}>
            <div className="space-y-3">
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Client:</span>
                <span className="text-zinc-900">{clientNames}</span>
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>File No.:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={fileNumber}
                  onChange={(e) => setFileNumber(e.target.value)}
                  placeholder={matterCode}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Invoice No.:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Enter invoice number"
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Re:</span>
                <input
                  type="text"
                  className="flex-1 border-0 border-b border-zinc-300 bg-transparent px-0 py-0 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-0"
                  value={reField}
                  onChange={(e) => setReField(e.target.value)}
                  placeholder={matterName}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-start">
                <span className="font-bold text-zinc-900" style={{ minWidth: '110px', display: 'inline-block' }}>Date:</span>
                <span className="text-zinc-900" style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}>{new Date().toLocaleDateString("en-GB")}</span>
              </div>
            </div>
          </div>

          {/* Total Durations and Total Cost - Above table */}
          <div className="mb-4" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '11pt' }}>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <span className="font-bold text-zinc-900">Total Durations:</span>
                <input
                  type="number"
                  step="0.01"
                  className="w-24 rounded border border-zinc-300 px-2 py-1 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  value={invoiceTotalDuration}
                  onChange={(e) => setInvoiceTotalDuration(parseFloat(e.target.value) || 0)}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-zinc-900">Total Cost:</span>
                <input
                  type="number"
                  step="0.01"
                  className="w-32 rounded border border-zinc-300 px-2 py-1 text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  value={invoiceTotalCost}
                  onChange={(e) => setInvoiceTotalCost(parseFloat(e.target.value) || 0)}
                  style={{ fontSize: '11pt', fontFamily: 'Helvetica, Arial, sans-serif' }}
                />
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
                    {invoiceTotalCost.toFixed(2)}
                  </td>
                </tr>
                <tr style={{ backgroundColor: '#b4b4b4' }}>
                  <td className="px-4 py-2 font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    Total
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-zinc-900" style={{ fontSize: '11pt', border: '1px solid #000' }}>
                    {invoiceTotalCost.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Total Amount Due in Words */}
          <div className="mb-6" style={{ fontFamily: 'Times New Roman, serif', fontSize: '14pt' }}>
            <p className="text-zinc-900" style={{ lineHeight: '1.5' }}>
              <span className="font-bold">Total Amount Due:</span> <span className="font-normal">{convertAmountToWords(invoiceTotalCost)}</span>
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

          {/* Print Invoice Button */}
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handlePrintInvoice}
              className="rounded border-2 border-red-900 bg-white px-6 py-2 text-sm font-medium text-red-900 hover:bg-red-50"
            >
              Print
            </button>
          </div>
        </section>
      )}

      {/* Invoices Table Section - Shown when "View Invoices" is clicked, below Invoice layout */}
      {showInvoices && reportRows.length > 0 && (
        <section className="mt-6 rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">Invoices</h2>
            <button
              type="button"
              onClick={() => {
                setShowInvoices(false);
                setActiveTab("");
              }}
              className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
          </div>

          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-600">
              Loading...
            </div>
          ) : (
            <DataTable
              columns={columns as any}
              rows={rows}
              pageSize={15}
              renderCell={({ row, column }) => {
                if (column.key === "saveDiscard") {
                  const hasChanges = editingRows.has(row.id);
                  const isDisabled = !hasChanges;

                  return (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const newStatus = billingStatusChanges[row.id];
                            const timesheetRow = reportRows.find(r => r.id === row.id);
                            if (!timesheetRow) return;

                            // Find billing status ID from label
                            const billingStatusOption = billingStatuses.find(
                              (s) => s.label === newStatus
                            );
                            if (!billingStatusOption) {
                              alert("Invalid billing status");
                              return;
                            }

                            // Get the actual userId from the timesheet data
                            const timesheetRes = await fetch(`/api/timesheets/${row.id}`);
                            if (!timesheetRes.ok) {
                              throw new Error("Failed to fetch timesheet data");
                            }
                            const timesheetData = await timesheetRes.json();
                            const userId = timesheetData.timesheet?.userId || timesheetData.timesheet?.usersId;

                            if (!userId) {
                              throw new Error("User ID not found");
                            }

                            // Update timesheet billing status
                            const res = await fetch(`/api/timesheets/${row.id}`, {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                date: timesheetRow.timeSheetDate instanceof Date 
                                  ? timesheetRow.timeSheetDate.toISOString().slice(0, 16)
                                  : new Date(timesheetRow.timeSheetDate).toISOString().slice(0, 16),
                                userId: userId,
                                clientId: timesheetRow.clientId,
                                matterId: timesheetRow.matterId,
                                activityId: timesheetRow.activityId || 1,
                                timeDuration: timesheetRow.timeDuration,
                                hours: timesheetRow.timeSheetHours,
                                cost: timesheetRow.timeSheetCost,
                                timeSheetStatusId: timesheetRow.timeSheetStatusId,
                                comments: timesheetRow.comments,
                                active: timesheetRow.timeSheetIsActive,
                                billingStatusId: billingStatusOption.value,
                              }),
                            });

                            if (!res.ok) {
                              const errorData = await res.json();
                              throw new Error(errorData?.error || "Failed to update billing status");
                            }

                            // Remove from editing rows and clear changes
                            setEditingRows((prev) => {
                              const next = new Set(prev);
                              next.delete(row.id);
                              return next;
                            });
                            setBillingStatusChanges((prev) => {
                              const next = { ...prev };
                              delete next[row.id];
                              return next;
                            });
                            setOriginalBillingStatuses((prev) => {
                              const next = { ...prev };
                              next[row.id] = newStatus;
                              return next;
                            });

                            // Reload report data
                            await loadReport();
                            alert("Billing status updated successfully");
                          } catch (error: any) {
                            console.error("Error saving billing status:", error);
                            alert(`Error: ${error?.message || "Failed to save"}`);
                          }
                        }}
                        disabled={isDisabled}
                        className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                          isDisabled
                            ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          // Restore original value
                          setBillingStatusChanges((prev) => {
                            const next = { ...prev };
                            delete next[row.id];
                            return next;
                          });
                          setEditingRows((prev) => {
                            const next = new Set(prev);
                            next.delete(row.id);
                            return next;
                          });
                        }}
                        disabled={isDisabled}
                        className={`rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium ${
                          isDisabled
                            ? "bg-zinc-50 text-zinc-400 cursor-not-allowed"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        Discard
                      </button>
                    </div>
                  );
                }
                if (column.key === "billingStatus") {
                  const originalStatus = originalBillingStatuses[row.id] || reportRows.find(r => r.id === row.id)?.billingStatus || "";
                  const currentStatus = billingStatusChanges[row.id] !== undefined 
                    ? billingStatusChanges[row.id] 
                    : originalStatus;

                  return (
                    <select
                      value={currentStatus}
                      onChange={(e) => {
                        const newStatus = e.target.value;
                        setBillingStatusChanges((prev) => ({
                          ...prev,
                          [row.id]: newStatus,
                        }));
                        // Store original value if not already stored
                        if (!originalBillingStatuses[row.id]) {
                          setOriginalBillingStatuses((prev) => ({
                            ...prev,
                            [row.id]: originalStatus,
                          }));
                        }
                        // Add to editing rows to enable Save/Discard
                        setEditingRows((prev) => {
                          const next = new Set(prev);
                          next.add(row.id);
                          return next;
                        });
                      }}
                      className="w-full rounded border border-zinc-300 px-2 py-1 text-xs focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    >
                      <option value="">Select status</option>
                      {billingStatuses.map((status) => (
                        <option key={status.value} value={status.label}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  );
                }
                return null;
              }}
            />
          )}

          {/* Summary Section */}
          {rows.length > 0 && (
            <div className="border-t border-zinc-200 px-4 py-3 bg-zinc-50">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-zinc-700">
                  Total Durations: {rows.reduce((sum, row) => sum + (row.timeDuration || 0), 0).toFixed(2)}
                </span>
                <span className="font-medium text-zinc-700">
                  Total Cost: {rows.reduce((sum, row) => sum + ((row.rating || 0) * (row.timeDuration || 0)), 0).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Printed Invoices Table Section - Shown when "Printed Invoice" is clicked */}
      {showPrintedInvoices && (
        <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <h2 className="text-base font-semibold text-zinc-900">Printed Invoices</h2>
            <button
              type="button"
              onClick={() => {
                setShowPrintedInvoices(false);
                setActiveTab("");
              }}
              className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
          </div>

          {invoicesLoading ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-600">
              Loading invoices...
            </div>
          ) : (
            <DataTable
              columns={[
                { key: "id", label: "ID", type: "number" as const },
                {
                  key: "invoiceNumber",
                  label: "InvoiceNumber",
                  type: "text" as const,
                },
                {
                  key: "invoiceDate",
                  label: "InvoiceDate",
                  type: "text" as const,
                },
                {
                  key: "clientName",
                  label: "ClientName",
                  type: "text" as const,
                },
                {
                  key: "matterName",
                  label: "MatterName",
                  type: "text" as const,
                },
                {
                  key: "actions",
                  label: "Actions",
                  type: "action" as const,
                  exportable: false,
                },
              ]}
              rows={invoices.map((inv) => ({
                id: inv.id,
                invoiceNumber: inv.invoiceNumber,
                invoiceDate: new Date(inv.invoiceDate).toLocaleDateString("en-GB"),
                clientName: inv.clientName,
                matterName: inv.matterName,
                actions: "Edit",
              }))}
              renderCell={({ row, column }) => {
                if (column.key === "actions") {
                  return (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        // TODO: Implement edit invoice functionality
                        alert(`Edit invoice ${row.id}`);
                      }}
                      className="rounded bg-red-900 px-3 py-1 text-xs font-medium text-white hover:bg-red-800"
                    >
                      Edit
                    </button>
                  );
                }
                return null;
              }}
              pageSize={50}
            />
          )}
        </section>
      )}
    </div>
  );
}
