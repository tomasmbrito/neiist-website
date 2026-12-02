"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, startOfDay, subDays } from "date-fns";
import { enGB, pt } from "date-fns/locale";
import { FaArrowLeft } from "react-icons/fa";
import { FiBarChart2 } from "react-icons/fi";
import { Button, ColorfulText, DateInput, EmptyState, Field, MultiSelect } from "@neiist/ui";
import OverviewBarList from "@/components/shop/manage/overview/OverviewBarList";
import OverviewDailyChart from "@/components/shop/manage/overview/OverviewDailyChart";
import OverviewFinance from "@/components/shop/manage/overview/OverviewFinance";
import OverviewMatrix from "@/components/shop/manage/overview/OverviewMatrix";
import OverviewProductTable from "@/components/shop/manage/overview/OverviewProductTable";
import OverviewSummary from "@/components/shop/manage/overview/OverviewSummary";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/i18n-config";
import styles from "@/styles/components/shop/manage/ShopOverview.module.css";
import type { Order, OrderSource } from "@/types/shop/order";
import type { OrderStatus } from "@/types/shop/orderStatus";
import { RESERVATION, type PaymentMethod } from "@/types/shop/payment";
import { getAcademicYearForDate, parseAcademicYearRange } from "@/utils/academicYearUtils";
import { formatMoney } from "@/utils/shop/moneyUtils";
import {
  buildOverviewLines,
  buildProductMatrices,
  getOverviewProducts,
  groupByCampus,
  groupByChannel,
  groupByDay,
  groupByOptions,
  groupByPaymentMethod,
  groupByStatus,
  groupProductFinance,
  summarizeFeesByMethod,
  summarizeFinance,
  summarizeOverview,
  type OverviewMetric,
  type ProductCosts,
} from "@/utils/shop/shopOverviewUtils";

type PeriodPreset = "today" | "last_7" | "last_30" | "academic_year" | "all_time";

const PERIOD_PRESETS: PeriodPreset[] = ["today", "last_7", "last_30", "academic_year", "all_time"];

function getPresetRange(preset: PeriodPreset): { from?: Date; to?: Date } {
  const today = startOfDay(new Date());
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "last_7":
      return { from: subDays(today, 6) };
    case "last_30":
      return { from: subDays(today, 29) };
    case "academic_year":
      return { from: parseAcademicYearRange(getAcademicYearForDate()).start };
    default:
      return {};
  }
}

interface ShopOverviewProps {
  orders: Order[];
  costs: ProductCosts;
  locale: Locale;
  basePath: string;
  dict: Dictionary["shop_overview"];
  statusLabels: Record<OrderStatus, string>;
  paymentLabels: Record<PaymentMethod, string>;
  channelLabels: Record<OrderSource, string>;
}

export default function ShopOverview({
  orders,
  costs,
  locale,
  basePath,
  dict,
  statusLabels,
  paymentLabels,
  channelLabels,
}: ShopOverviewProps) {
  const router = useRouter();
  const dateLocale = locale === "en" ? enGB : pt;
  const [preset, setPreset] = useState<PeriodPreset | null>("academic_year");
  const [range, setRange] = useState(() => getPresetRange("academic_year"));
  const [productKeys, setProductKeys] = useState<string[]>([]);
  const [metric, setMetric] = useState<OverviewMetric>("units");

  const productOptions = useMemo(() => getOverviewProducts(orders), [orders]);

  const lines = useMemo(
    () => buildOverviewLines(orders, { ...range, productKeys }, costs),
    [orders, range, productKeys, costs]
  );

  const overview = useMemo(
    () => ({
      summary: summarizeOverview(lines),
      statuses: groupByStatus(lines, statusLabels),
      finance: summarizeFinance(lines),
      productFinance: groupProductFinance(lines),
      fees: summarizeFeesByMethod(lines),
      matrices: buildProductMatrices(lines),
      options: groupByOptions(lines),
      campuses: groupByCampus(lines, dict.no_campus),
      payments: groupByPaymentMethod(
        lines,
        { ...paymentLabels, [RESERVATION]: dict.reservation },
        dict.no_payment
      ),
      channels: groupByChannel(lines, channelLabels),
      days: groupByDay(lines),
    }),
    [lines, statusLabels, paymentLabels, channelLabels, dict]
  );

  const paymentNotes = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(overview.fees)
          .filter(([, { fees }]) => fees > 0)
          .map(([method, { fees, rate }]) => [
            method,
            dict.fee_note
              .replace("{amount}", formatMoney(fees))
              .replace("{rate}", `${(rate * 100).toFixed(1)}%`),
          ])
      ),
    [overview.fees, dict.fee_note]
  );

  const periodText = useMemo(() => {
    const from = range.from ? format(range.from, "dd/MM/yyyy") : null;
    const to = range.to ? format(range.to, "dd/MM/yyyy") : null;
    const selected = productOptions.filter((option) => productKeys.includes(option.value));
    const products =
      selected.length > 0
        ? new Intl.ListFormat(locale).format(selected.map((option) => option.label))
        : dict.all_products;
    const period =
      from && to
        ? dict.period_range.replace("{from}", from).replace("{to}", to)
        : from
          ? dict.period_from.replace("{from}", from)
          : to
            ? dict.period_to.replace("{to}", to)
            : dict.period_all;
    return `${period} ${dict.period_product.replace("{product}", products)}`;
  }, [range, productKeys, productOptions, locale, dict]);

  const handlePreset = (next: PeriodPreset) => {
    setPreset(next);
    setRange(getPresetRange(next));
  };

  const handleDateChange = (key: "from" | "to", date?: Date) => {
    setPreset(null);
    setRange((prev) => ({ ...prev, [key]: date }));
  };

  return (
    <main className={styles.container}>
      <Button
        type="button"
        variant="ghost"
        color="neutral"
        className={styles.backBtn}
        onClick={() => router.push(`${basePath}/orders`)}>
        <FaArrowLeft /> {dict.back}
      </Button>

      <header className={styles.header}>
        <ColorfulText as="h1" className={styles.title} text={dict.title} />
        <p className={styles.period}>{periodText}</p>
      </header>

      <section className={styles.filters} aria-label={dict.filters_label}>
        <Field label={dict.period_label} className={styles.periodField}>
          <div className={styles.presets} role="group" aria-label={dict.period_label}>
            {PERIOD_PRESETS.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={preset === option ? "primary" : "outline"}
                aria-pressed={preset === option}
                onClick={() => handlePreset(option)}>
                {dict.presets[option]}
              </Button>
            ))}
          </div>
        </Field>
        <div className={styles.fields}>
          <Field label={dict.from_label} className={styles.dateField}>
            <DateInput
              value={range.from}
              onChange={(date) => handleDateChange("from", date)}
              placeholder={dict.date_placeholder}
              mobileDrawerTitle={dict.from_label}
              locale={dateLocale}
            />
          </Field>
          <Field label={dict.to_label} className={styles.dateField}>
            <DateInput
              value={range.to}
              onChange={(date) => handleDateChange("to", date)}
              placeholder={dict.date_placeholder}
              mobileDrawerTitle={dict.to_label}
              locale={dateLocale}
            />
          </Field>
          <Field label={dict.product_label} className={styles.productField}>
            <MultiSelect
              availableItems={productOptions}
              selectedItems={productKeys}
              onChange={setProductKeys}
              placeholder={dict.product_placeholder}
              searchPlaceholder={dict.product_search}
              noSelectionLabel={dict.all_products_selected}
              mobileDrawerTitle={dict.product_label}
            />
          </Field>
        </div>
      </section>

      {lines.length === 0 ? (
        <EmptyState
          icon={<FiBarChart2 size={64} />}
          title={dict.empty_title}
          description={dict.empty_hint}
          action={
            <Button variant="outline" size="sm" onClick={() => handlePreset("all_time")}>
              {dict.empty_action}
            </Button>
          }
        />
      ) : (
        <>
          <OverviewFinance
            finance={overview.finance}
            pendingUnits={overview.summary.pending.units}
            inventoryHref={`${basePath}/shop/manage`}
            dict={dict}
          />

          <OverviewProductTable rows={overview.productFinance} dict={dict} />

          <OverviewSummary summary={overview.summary} statuses={overview.statuses} dict={dict} />

          {overview.matrices.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{dict.matrix_section}</h2>
              <div className={styles.matrixGrid}>
                {overview.matrices.map((product) => (
                  <OverviewMatrix key={product.key} product={product} dict={dict} />
                ))}
              </div>
            </section>
          )}

          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>{dict.sales_section}</h2>
              <div className={styles.toolbar}>
                <ul className={styles.legend}>
                  <li className={styles.legendPaid}>{dict.legend_paid}</li>
                  <li className={styles.legendPending}>{dict.legend_pending}</li>
                </ul>
                <div className={styles.metricToggle} role="group" aria-label={dict.metric_label}>
                  {(["units", "amount"] as const).map((option) => (
                    <Button
                      key={option}
                      size="sm"
                      variant={metric === option ? "primary" : "ghost"}
                      aria-pressed={metric === option}
                      onClick={() => setMetric(option)}>
                      {option === "units" ? dict.metric_units : dict.metric_amount}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <OverviewDailyChart days={overview.days} metric={metric} dict={dict} />

            <div className={styles.breakdownGrid}>
              {overview.options.map((option) => (
                <OverviewBarList
                  key={option.key}
                  title={option.name}
                  rows={option.rows}
                  metric={metric}
                  dict={dict}
                />
              ))}
              <OverviewBarList
                title={dict.section_campus}
                rows={overview.campuses}
                metric={metric}
                dict={dict}
              />
              <OverviewBarList
                title={dict.section_payment}
                rows={overview.payments}
                notes={paymentNotes}
                metric={metric}
                dict={dict}
              />
              <OverviewBarList
                title={dict.section_channel}
                rows={overview.channels}
                metric={metric}
                dict={dict}
              />
            </div>
          </section>
        </>
      )}
    </main>
  );
}
