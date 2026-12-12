'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DashboardPageShell } from '@/components/shared/dashboard-page-shell';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  extractErrorMessage,
  matchingApi,
  type AdminMatchingConfigDto,
  type DiscoveredSystemOneModelDto,
  type MatchingTieBreakerMode,
  type SystemOneConnectionTestDto,
} from '@/lib/api';

const DEFAULT_SCORE_CRITERIA = [
  '0: Không phù hợp — Chuyên khoa không đáp ứng hoặc khác hoàn toàn khu vực',
  '1: Ít phù hợp — Chuyên khoa chưa sát nhu cầu hoặc cách xa khu vực gia đình',
  '2: Trung bình — Đáp ứng cơ bản chuyên khoa hoặc ở quận lân cận/cùng thành phố',
  '3: Phù hợp tốt — Chuyên khoa sát nhu cầu, kinh nghiệm tốt và khu vực thuận tiện',
  '4: Rất phù hợp — Đúng chuyên khoa trọng tâm, cùng quận/phường và hồ sơ nổi bật',
];

interface FormState {
  enabled: boolean;
  endpointUrl: string;
  modelName: string;
  questionType: 'score' | 'noul';
  apiKeyInput: string;
  clearApiKey: boolean;
  timeoutMs: string;
  maxCandidates: string;
  minFitThreshold: string;
  fitWeight: string;
  vacancyWeight: string;
  tieBreakerMode: MatchingTieBreakerMode;
  defaultIncludeNearbyAreas: boolean;
  fallbackAreaWeight: string;
  maxAlternatives: string;
  sessionTtlHours: string;
  minCandidatesBeforeRelax: string;
  allowFamilyProfilePrefill: boolean;
  promptInstruction: string;
  scoreCriteriaDescriptions: string[];
}

const DEFAULT_FORM: FormState = {
  enabled: true,
  endpointUrl: 'http://localhost:11434/v1/systemone',
  modelName: 'd3:4b',
  questionType: 'score',
  apiKeyInput: '',
  clearApiKey: false,
  timeoutMs: '25000',
  maxCandidates: '10',
  minFitThreshold: '0.60',
  fitWeight: '0.90',
  vacancyWeight: '0.10',
  tieBreakerMode: 'FIT_AND_AREA_FIRST',
  defaultIncludeNearbyAreas: true,
  fallbackAreaWeight: '0.50',
  maxAlternatives: '3',
  sessionTtlHours: '24',
  minCandidatesBeforeRelax: '4',
  allowFamilyProfilePrefill: true,
  promptInstruction: '',
  scoreCriteriaDescriptions: [...DEFAULT_SCORE_CRITERIA],
};

type NumericFieldKey =
  | 'timeoutMs'
  | 'maxCandidates'
  | 'minFitThreshold'
  | 'fitWeight'
  | 'vacancyWeight'
  | 'fallbackAreaWeight'
  | 'maxAlternatives'
  | 'sessionTtlHours'
  | 'minCandidatesBeforeRelax';

interface NumericRule {
  key: NumericFieldKey;
  label: string;
  min: number;
  max: number;
  integer?: boolean;
}

const NUMERIC_RULES: NumericRule[] = [
  { key: 'timeoutMs', label: 'Timeout (ms)', min: 1000, max: 120000, integer: true },
  { key: 'maxCandidates', label: 'Ứng viên tối đa / lượt', min: 1, max: 30, integer: true },
  { key: 'minFitThreshold', label: 'Ngưỡng phù hợp tối thiểu', min: 0, max: 1 },
  { key: 'fitWeight', label: 'Trọng số điểm Model', min: 0, max: 1 },
  { key: 'vacancyWeight', label: 'Trọng số độ trống slot', min: 0, max: 1 },
  { key: 'fallbackAreaWeight', label: 'Trọng số khu vực lân cận', min: 0, max: 1 },
  { key: 'maxAlternatives', label: 'Số bác sĩ thay thế tối đa', min: 0, max: 10, integer: true },
  { key: 'sessionTtlHours', label: 'Thời hạn phiên (giờ)', min: 1, max: 168, integer: true },
  { key: 'minCandidatesBeforeRelax', label: 'Ngưỡng nới lỏng học vị', min: 1, max: 20, integer: true },
];

function describedBy(baseId: string, hasError: boolean, hasHint = true): string | undefined {
  const ids: string[] = [];
  if (hasHint) ids.push(`${baseId}-hint`);
  if (hasError) ids.push(`${baseId}-error`);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function validateForm(form: FormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.endpointUrl.trim()) {
    errors.endpointUrl = 'Endpoint URL không được để trống.';
  }
  if (!form.modelName.trim()) {
    errors.modelName = 'Tên model không được để trống.';
  }
  for (const rule of NUMERIC_RULES) {
    const raw = form[rule.key].trim();
    const num = Number(raw);
    if (!raw || !Number.isFinite(num)) {
      errors[rule.key] = `${rule.label} phải là số hợp lệ.`;
      continue;
    }
    if (rule.integer && !Number.isInteger(num)) {
      errors[rule.key] = `${rule.label} phải là số nguyên.`;
      continue;
    }
    if (num < rule.min || num > rule.max) {
      errors[rule.key] = `${rule.label} phải nằm trong khoảng ${rule.min} – ${rule.max}.`;
    }
  }
  if (form.questionType === 'score') {
    form.scoreCriteriaDescriptions.forEach((desc, idx) => {
      if (!desc.trim()) {
        errors[`scoreCriteria.${idx}`] = `Mô tả mức ${idx} không được để trống.`;
      }
    });
  }
  return errors;
}

const FIELD_META: Record<string, { tab: 'connection' | 'policy' | 'prompt'; elementId: string }> = {
  endpointUrl: { tab: 'connection', elementId: 'systemone-endpoint-url' },
  modelName: { tab: 'connection', elementId: 'systemone-model-name' },
  timeoutMs: { tab: 'policy', elementId: 'systemone-timeout' },
  maxCandidates: { tab: 'policy', elementId: 'systemone-max-candidates' },
  minFitThreshold: { tab: 'policy', elementId: 'systemone-min-fit' },
  fitWeight: { tab: 'policy', elementId: 'systemone-fit-weight' },
  vacancyWeight: { tab: 'policy', elementId: 'systemone-vacancy-weight' },
  fallbackAreaWeight: { tab: 'policy', elementId: 'systemone-fallback-area-weight' },
  maxAlternatives: { tab: 'policy', elementId: 'systemone-max-alternatives' },
  sessionTtlHours: { tab: 'policy', elementId: 'systemone-session-ttl' },
  minCandidatesBeforeRelax: { tab: 'policy', elementId: 'systemone-min-relax' },
  'scoreCriteria.0': { tab: 'prompt', elementId: 'systemone-score-criteria-0' },
  'scoreCriteria.1': { tab: 'prompt', elementId: 'systemone-score-criteria-1' },
  'scoreCriteria.2': { tab: 'prompt', elementId: 'systemone-score-criteria-2' },
  'scoreCriteria.3': { tab: 'prompt', elementId: 'systemone-score-criteria-3' },
  'scoreCriteria.4': { tab: 'prompt', elementId: 'systemone-score-criteria-4' },
};

function dtoToForm(dto: AdminMatchingConfigDto): FormState {
  return {
    enabled: dto.enabled,
    endpointUrl: dto.endpointUrl,
    modelName: dto.modelName,
    questionType: dto.questionType,
    apiKeyInput: '',
    clearApiKey: false,
    timeoutMs: String(dto.timeoutMs),
    maxCandidates: String(dto.maxCandidates),
    minFitThreshold: dto.minFitThreshold.toFixed(2),
    fitWeight: dto.fitWeight.toFixed(2),
    vacancyWeight: dto.vacancyWeight.toFixed(2),
    tieBreakerMode: dto.tieBreakerMode ?? 'FIT_AND_AREA_FIRST',
    defaultIncludeNearbyAreas: dto.defaultIncludeNearbyAreas ?? true,
    fallbackAreaWeight: (dto.fallbackAreaWeight ?? 0.5).toFixed(2),
    maxAlternatives: String(dto.maxAlternatives ?? 3),
    sessionTtlHours: String(dto.sessionTtlHours ?? 24),
    minCandidatesBeforeRelax: String(dto.minCandidatesBeforeRelax ?? 4),
    allowFamilyProfilePrefill: dto.allowFamilyProfilePrefill ?? true,
    promptInstruction: dto.promptInstruction ?? '',
    scoreCriteriaDescriptions:
      dto.scoreCriteriaDescriptions?.length === 5
        ? [...dto.scoreCriteriaDescriptions]
        : [...DEFAULT_SCORE_CRITERIA],
  };
}

function MatchingPolicySection({
  form,
  setForm,
  fieldErrors,
  clearFieldError,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  fieldErrors: Record<string, string>;
  clearFieldError: (key: string) => void;
}) {
  return (
    <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
          <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">rule</span>
          </span>
          <span>Chính sách Điều phối &amp; Khu vực lân cận</span>
        </CardTitle>
        <CardDescription className="text-xs text-slate-600">
          Kiểm soát chiến lược xếp hạng và mặc định wizard tìm bác sĩ cho gia đình.
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="pt-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="systemone-tie-breaker" className="text-sm font-semibold text-slate-700">
              Chế độ ưu tiên xếp hạng
            </Label>
            <Select
              value={form.tieBreakerMode}
              onValueChange={(value) =>
                setForm((prev) => ({
                  ...prev,
                  tieBreakerMode: value as MatchingTieBreakerMode,
                }))
              }
            >
              <SelectTrigger
                id="systemone-tie-breaker"
                aria-describedby="systemone-tie-breaker-hint"
                className="w-full bg-white text-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FIT_AND_AREA_FIRST">
                  Ưu tiên phù hợp &amp; gần nhà
                </SelectItem>
                <SelectItem value="LOAD_BALANCE">
                  Chia đều suất trống đối tác
                </SelectItem>
              </SelectContent>
            </Select>
            <p id="systemone-tie-breaker-hint" className="text-xs text-slate-600">
              Chọn cách xử lý khi nhiều bác sĩ có điểm tương đương.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="systemone-fallback-area-weight" className="text-sm font-semibold text-slate-700">
              Trọng số khu vực lân cận
            </Label>
            <Input
              id="systemone-fallback-area-weight"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={form.fallbackAreaWeight}
              aria-invalid={Boolean(fieldErrors.fallbackAreaWeight)}
              aria-describedby={describedBy('systemone-fallback-area-weight', Boolean(fieldErrors.fallbackAreaWeight))}
              onChange={(e) => {
                clearFieldError('fallbackAreaWeight');
                setForm((prev) => ({ ...prev, fallbackAreaWeight: e.target.value }));
              }}
              className="tabular-nums text-sm"
            />
            <p id="systemone-fallback-area-weight-hint" className="text-xs text-slate-600">
              Hệ số điểm khi ghép bác sĩ ở quận/phường lân cận (0.00–1.00).
            </p>
            {fieldErrors.fallbackAreaWeight && (
              <p id="systemone-fallback-area-weight-error" role="alert" className="text-xs text-destructive font-medium">
                {fieldErrors.fallbackAreaWeight}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="systemone-max-alternatives" className="text-sm font-semibold text-slate-700">
              Số bác sĩ thay thế tối đa
            </Label>
            <Input
              id="systemone-max-alternatives"
              type="number"
              min={0}
              max={10}
              value={form.maxAlternatives}
              aria-invalid={Boolean(fieldErrors.maxAlternatives)}
              aria-describedby={describedBy('systemone-max-alternatives', Boolean(fieldErrors.maxAlternatives))}
              onChange={(e) => {
                clearFieldError('maxAlternatives');
                setForm((prev) => ({ ...prev, maxAlternatives: e.target.value }));
              }}
              className="tabular-nums text-sm"
            />
            <p id="systemone-max-alternatives-hint" className="text-xs text-slate-600">
              Số gợi ý dự phòng khi bác sĩ chính từ chối (0–10).
            </p>
            {fieldErrors.maxAlternatives && (
              <p id="systemone-max-alternatives-error" role="alert" className="text-xs text-destructive font-medium">
                {fieldErrors.maxAlternatives}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="systemone-session-ttl" className="text-sm font-semibold text-slate-700">
              Thời hạn phiên (giờ)
            </Label>
            <Input
              id="systemone-session-ttl"
              type="number"
              min={1}
              max={168}
              value={form.sessionTtlHours}
              aria-invalid={Boolean(fieldErrors.sessionTtlHours)}
              aria-describedby={describedBy('systemone-session-ttl', Boolean(fieldErrors.sessionTtlHours))}
              onChange={(e) => {
                clearFieldError('sessionTtlHours');
                setForm((prev) => ({ ...prev, sessionTtlHours: e.target.value }));
              }}
              className="tabular-nums text-sm"
            />
            <p id="systemone-session-ttl-hint" className="text-xs text-slate-600">
              Thời gian giữ hiệu lực của phiên gợi ý bác sĩ (1–168 giờ).
            </p>
            {fieldErrors.sessionTtlHours && (
              <p id="systemone-session-ttl-error" role="alert" className="text-xs text-destructive font-medium">
                {fieldErrors.sessionTtlHours}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="systemone-min-relax" className="text-sm font-semibold text-slate-700">
              Ngưỡng nới lỏng học vị
            </Label>
            <Input
              id="systemone-min-relax"
              type="number"
              min={1}
              max={20}
              value={form.minCandidatesBeforeRelax}
              aria-invalid={Boolean(fieldErrors.minCandidatesBeforeRelax)}
              aria-describedby={describedBy('systemone-min-relax', Boolean(fieldErrors.minCandidatesBeforeRelax))}
              onChange={(e) => {
                clearFieldError('minCandidatesBeforeRelax');
                setForm((prev) => ({
                  ...prev,
                  minCandidatesBeforeRelax: e.target.value,
                }));
              }}
              className="tabular-nums text-sm"
            />
            <p id="systemone-min-relax-hint" className="text-xs text-slate-600">
              Số ứng viên tối thiểu trước khi nới lỏng học vị (1–20).
            </p>
            {fieldErrors.minCandidatesBeforeRelax && (
              <p id="systemone-min-relax-error" role="alert" className="text-xs text-destructive font-medium">
                {fieldErrors.minCandidatesBeforeRelax}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <Label
              htmlFor="systemone-default-nearby"
              className="cursor-pointer text-sm font-medium text-slate-800"
            >
              Mặc định gợi ý quận lân cận
            </Label>
            <Switch
              id="systemone-default-nearby"
              checked={form.defaultIncludeNearbyAreas}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, defaultIncludeNearbyAreas: checked }))
              }
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <Label
              htmlFor="systemone-allow-prefill"
              className="cursor-pointer text-sm font-medium text-slate-800"
            >
              Tự động nạp hồ sơ gia đình
            </Label>
            <Switch
              id="systemone-allow-prefill"
              checked={form.allowFamilyProfilePrefill}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, allowFamilyProfilePrefill: checked }))
              }
            />
          </div>
        </div>

      </CardContent>
    </Card>
  );
}

function PromptCriteriaSection({
  form,
  setForm,
  fieldErrors,
  clearFieldError,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  fieldErrors: Record<string, string>;
  clearFieldError: (key: string) => void;
}) {
  const handleRestoreDefaults = () => {
    for (let i = 0; i < 5; i += 1) {
      clearFieldError(`scoreCriteria.${i}`);
    }
    setForm((prev) => ({
      ...prev,
      scoreCriteriaDescriptions: [...DEFAULT_SCORE_CRITERIA],
    }));
  };

  const isNoulMode = form.questionType === 'noul';

  return (
    <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
              <span className="w-7 h-7 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">format_list_numbered</span>
              </span>
              <span>Chỉ dẫn Prompt &amp; Thang 5 mức điểm AI (0..4)</span>
            </CardTitle>
            <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 tabular-nums text-xs">
              Ngưỡng phù hợp hiện tại: {form.minFitThreshold || '—'}
            </Badge>
          </div>
          <CardDescription className="text-xs text-slate-600">
            Thang 0–4 được chuẩn hóa tuyến tính về [0.00..1.00] (ví dụ: mức 2 = 0.50, mức 3 = 0.75) để so với Ngưỡng phù hợp tối thiểu.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRestoreDefaults}
          className="shrink-0 bg-white text-xs font-medium"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-slate-500">restart_alt</span>
          Khôi phục mô tả mặc định
        </Button>
      </CardHeader>
      <Separator />
      <CardContent className="pt-6 space-y-6">
        {isNoulMode && (
          <Alert className="border-amber-200 bg-amber-50/80 text-amber-950 rounded-xl">
            <AlertTitle className="text-sm font-semibold">
              Đang dùng kiểu đánh giá noul (xác suất trực tiếp [0..1])
            </AlertTitle>
            <AlertDescription className="text-xs text-amber-900">
              Ở chế độ noul, mô hình AI trả về xác suất trực tiếp nên bảng mô tả 5 mức điểm score (0..4) bên dưới tạm không được áp dụng.
            </AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="systemone-prompt-instruction" className="text-sm font-semibold text-slate-700">
              Chỉ dẫn bổ sung cho AI
            </Label>
            <span className="text-xs text-slate-600 tabular-nums">
              {form.promptInstruction.length}/255
            </span>
          </div>
          <Input
            id="systemone-prompt-instruction"
            maxLength={255}
            value={form.promptInstruction}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, promptInstruction: e.target.value }))
            }
            placeholder="Ví dụ: Ưu tiên bác sĩ cùng quận/phường và có kinh nghiệm bệnh mạn tính..."
            className="bg-white text-sm"
          />
        </div>

        <fieldset className={`space-y-2.5 ${isNoulMode ? 'opacity-60' : ''}`}>
          <legend className="text-sm font-semibold text-slate-700">
            Mô tả 5 mức điểm score (0..4)
          </legend>
          <div className="grid grid-cols-1 gap-2.5">
            {form.scoreCriteriaDescriptions.map((desc, idx) => {
              const errorKey = `scoreCriteria.${idx}`;
              const errorMsg = fieldErrors[errorKey];
              const inputId = `systemone-score-criteria-${idx}`;
              return (
                <div key={idx} className="space-y-1">
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] items-center gap-2">
                    <Label
                      htmlFor={inputId}
                      className="text-sm font-medium text-slate-700"
                    >
                      Mô tả mức {idx}
                    </Label>
                    <Input
                      id={inputId}
                      maxLength={255}
                      value={desc}
                      aria-invalid={Boolean(errorMsg)}
                      aria-describedby={describedBy(inputId, Boolean(errorMsg), false)}
                      onChange={(e) => {
                        clearFieldError(errorKey);
                        const nextVal = e.target.value;
                        setForm((prev) => {
                          const next = [...prev.scoreCriteriaDescriptions];
                          next[idx] = nextVal;
                          return { ...prev, scoreCriteriaDescriptions: next };
                        });
                      }}
                      className="bg-white text-sm"
                    />
                    <span className="text-xs text-slate-600 tabular-nums text-right">
                      {desc.length}/255
                    </span>
                  </div>
                  {errorMsg && (
                    <p id={`${inputId}-error`} role="alert" className="sm:pl-[128px] text-xs text-destructive font-medium">
                      {errorMsg}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      </CardContent>
    </Card>
  );
}

type PresetKey = 'ollama-local' | 'ollama-docker' | 'typesafe';
type MatchingConfigTab = 'connection' | 'policy' | 'prompt';

export function AdminMatchingConfigView() {
  const [activeTab, setActiveTab] = useState<MatchingConfigTab>('connection');
  const [savedConfig, setSavedConfig] =
    useState<AdminMatchingConfigDto | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<
    DiscoveredSystemOneModelDto[]
  >([]);
  const [discoveryMessage, setDiscoveryMessage] = useState<string | null>(null);
  const [testResult, setTestResult] =
    useState<SystemOneConnectionTestDto | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement | null>(null);
  const [pendingDisableConfirm, setPendingDisableConfirm] = useState(false);
  const [pendingPreset, setPendingPreset] = useState<PresetKey | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);

  const clearFieldError = useCallback((key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await matchingApi.getAdminMatchingConfig();
      setSavedConfig(data);
      setForm(dtoToForm(data));
      setFieldErrors({});
    } catch (err) {
      const message = extractErrorMessage(
        err,
        'Không thể tải cấu hình model System One hiện tại.',
      );
      setLoadError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const savedFormSnapshot = useMemo(
    () => (savedConfig ? JSON.stringify(dtoToForm(savedConfig)) : null),
    [savedConfig],
  );

  const isDirty = useMemo(() => {
    if (!savedFormSnapshot) return false;
    return JSON.stringify(form) !== savedFormSnapshot;
  }, [form, savedFormSnapshot]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isLoading && !isSaving && !(loadError && !savedConfig)) {
          formRef.current?.requestSubmit();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLoading, isSaving, loadError, savedConfig]);

  const weightsSum = useMemo(() => {
    const fit = Number(form.fitWeight);
    const vac = Number(form.vacancyWeight);
    if (!Number.isFinite(fit) || !Number.isFinite(vac)) return NaN;
    return Number((fit + vac).toFixed(4));
  }, [form.fitWeight, form.vacancyWeight]);

  const isWeightsValid =
    Number.isFinite(weightsSum) && Math.abs(weightsSum - 1) <= 0.01;

  const isLocalDraft = useMemo(() => {
    try {
      const host = new URL(form.endpointUrl.trim()).hostname.toLowerCase();
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === 'host.docker.internal' ||
        host.endsWith('.local')
      );
    } catch {
      return false;
    }
  }, [form.endpointUrl]);

  const applyPreset = (preset: PresetKey) => {
    setTestResult(null);
    setFieldErrors({});
    if (preset === 'ollama-local') {
      setForm((prev) => ({
        ...prev,
        endpointUrl: 'http://localhost:11434/v1/systemone',
        modelName: 'd3:4b',
        questionType: 'score',
        apiKeyInput: '',
        clearApiKey: true,
        timeoutMs: '25000',
        maxCandidates: '10',
      }));
      return;
    }
    if (preset === 'ollama-docker') {
      setForm((prev) => ({
        ...prev,
        endpointUrl: 'http://host.docker.internal:11434/v1/systemone',
        modelName: 'd3:4b',
        questionType: 'score',
        apiKeyInput: '',
        clearApiKey: true,
        timeoutMs: '25000',
        maxCandidates: '10',
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      endpointUrl: 'https://api.typesafe.ai/v1/systemone',
      modelName: 'jev-1.14.0',
      questionType: 'score',
      clearApiKey: false,
      timeoutMs: '10000',
      maxCandidates: '15',
    }));
  };

  const requestPreset = (preset: PresetKey) => {
    if (isLoading || isSaving || (loadError && !savedConfig)) return;
    if (isDirty) {
      setPendingPreset(preset);
      return;
    }
    applyPreset(preset);
  };

  const handleWeightChange = (
    field: 'fitWeight' | 'vacancyWeight',
    value: string,
  ) => {
    clearFieldError('fitWeight');
    clearFieldError('vacancyWeight');
    const num = Number(value);
    const otherField = field === 'fitWeight' ? 'vacancyWeight' : 'fitWeight';
    setForm((prev) => ({
      ...prev,
      [field]: value,
      ...(value.trim() !== '' && Number.isFinite(num) && num >= 0 && num <= 1
        ? { [otherField]: (1 - num).toFixed(2) }
        : {}),
    }));
  };

  const handleDiscoverModels = async () => {
    setIsDiscovering(true);
    setDiscoveryMessage(null);
    try {
      const res = await matchingApi.discoverSystemOneModels(
        form.endpointUrl.trim() || undefined,
      );
      setDiscoveredModels(res.models);
      if (!res.reachable) {
        setDiscoveryMessage(
          res.message || `Không đọc được danh sách model tại ${res.origin}.`,
        );
      } else if (res.models.length === 0) {
        setDiscoveryMessage(
          `Máy chủ ${res.origin} đang hoạt động nhưng chưa có model nào được nạp.`,
        );
      } else {
        toast.success(
          `Đã tìm thấy ${res.models.length} model từ ${res.origin}.`,
        );
      }
    } catch (err) {
      setDiscoveryMessage(
        extractErrorMessage(err, 'Không thể quét danh sách model Ollama.'),
      );
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleTestConnection = async () => {
    const endpointUrl = form.endpointUrl.trim();
    const modelName = form.modelName.trim();
    const timeoutMs = Number(form.timeoutMs);

    if (!endpointUrl || !modelName) {
      toast.error(
        'Vui lòng nhập đầy đủ Endpoint URL và Tên model để kiểm tra.',
      );
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await matchingApi.testAdminMatchingConfig({
        endpointUrl,
        modelName,
        questionType: form.questionType,
        ...(form.apiKeyInput.trim() ? { apiKey: form.apiKeyInput.trim() } : {}),
        ...(form.clearApiKey ? { clearApiKey: true } : {}),
        ...(Number.isFinite(timeoutMs) && timeoutMs >= 1000
          ? { timeoutMs: Math.floor(timeoutMs) }
          : {}),
      });
      setTestResult(res);
      if (res.ok) {
        toast.success(
          `Kết nối thành công (${res.latencyMs} ms) với model ${res.resolvedModel ?? res.modelName}.`,
        );
      } else {
        toast.error(
          res.errorMessage ||
            'Endpoint không phản hồi đúng chuẩn /v1/systemone.',
        );
      }
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Kiểm tra kết nối model System One thất bại.'),
      );
    } finally {
      setIsTesting(false);
    }
  };

  const focusFirstError = useCallback((firstKey: string) => {
    const meta = FIELD_META[firstKey];
    if (!meta) return;
    setActiveTab(meta.tab);
    requestAnimationFrame(() => {
      const el = document.getElementById(meta.elementId);
      el?.focus();
      el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstError(Object.keys(errors)[0]);
      toast.error('Vui lòng kiểm tra lại các trường đang nhập chưa hợp lệ.');
      return;
    }
    if (!isWeightsValid) {
      focusFirstError('fitWeight');
      toast.error('Tổng trọng số độ phù hợp và độ trống slot phải bằng 1.00.');
      return;
    }
    setFieldErrors({});

    const endpointUrl = form.endpointUrl.trim();
    const modelName = form.modelName.trim();
    const timeoutMs = Number(form.timeoutMs);
    const maxCandidates = Number(form.maxCandidates);
    const minFitThreshold = Number(form.minFitThreshold);
    const fitWeight = Number(form.fitWeight);
    const vacancyWeight = Number(form.vacancyWeight);
    const fallbackAreaWeight = Number(form.fallbackAreaWeight);
    const maxAlternatives = Number(form.maxAlternatives);
    const sessionTtlHours = Number(form.sessionTtlHours);
    const minCandidatesBeforeRelax = Number(form.minCandidatesBeforeRelax);

    setIsSaving(true);
    try {
      const updated = await matchingApi.updateAdminMatchingConfig({
        enabled: form.enabled,
        endpointUrl,
        modelName,
        questionType: form.questionType,
        ...(form.apiKeyInput.trim() ? { apiKey: form.apiKeyInput.trim() } : {}),
        ...(form.clearApiKey ? { clearApiKey: true } : {}),
        timeoutMs: Math.floor(timeoutMs),
        maxCandidates: Math.floor(maxCandidates),
        minFitThreshold,
        fitWeight,
        vacancyWeight,
        tieBreakerMode: form.tieBreakerMode,
        defaultIncludeNearbyAreas: form.defaultIncludeNearbyAreas,
        fallbackAreaWeight,
        maxAlternatives: Math.floor(maxAlternatives),
        sessionTtlHours: Math.floor(sessionTtlHours),
        minCandidatesBeforeRelax: Math.floor(minCandidatesBeforeRelax),
        allowFamilyProfilePrefill: form.allowFamilyProfilePrefill,
        promptInstruction: form.promptInstruction.trim(),
        scoreCriteriaDescriptions: form.scoreCriteriaDescriptions.map((s) =>
          s.trim(),
        ),
      });
      setSavedConfig(updated);
      setForm(dtoToForm(updated));
      toast.success(
        `Đã lưu cấu hình System One (${updated.modelName}) và áp dụng ngay cho Track B.`,
      );
    } catch (err) {
      toast.error(
        extractErrorMessage(err, 'Không thể lưu cấu hình AI Matching.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (savedConfig) {
      setForm(dtoToForm(savedConfig));
    } else {
      setForm(DEFAULT_FORM);
    }
    setFieldErrors({});
    setTestResult(null);
  };

  const fitNum = Number(form.fitWeight);
  const vacNum = Number(form.vacancyWeight);
  const fitPercent = Number.isFinite(fitNum)
    ? Math.max(0, Math.min(100, Math.round(fitNum * 100)))
    : 90;
  const vacPercent = Number.isFinite(vacNum)
    ? Math.max(0, Math.min(100, Math.round(vacNum * 100)))
    : 10;

  const connectionTabHasError = Boolean(
    fieldErrors.endpointUrl || fieldErrors.modelName,
  );
  const policyTabHasError = Boolean(
    !isWeightsValid ||
      fieldErrors.timeoutMs ||
      fieldErrors.maxCandidates ||
      fieldErrors.minFitThreshold ||
      fieldErrors.fitWeight ||
      fieldErrors.vacancyWeight ||
      fieldErrors.fallbackAreaWeight ||
      fieldErrors.maxAlternatives ||
      fieldErrors.sessionTtlHours ||
      fieldErrors.minCandidatesBeforeRelax,
  );
  const promptTabHasError = Object.keys(fieldErrors).some((k) =>
    k.startsWith('scoreCriteria'),
  );

  return (
    <DashboardPageShell>
      <div data-testid="admin-matching-config-view" className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-2 border-b border-slate-200/70">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-indigo-700 text-white flex items-center justify-center shadow-sm shrink-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[24px]">psychology</span>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                    Cấu hình AI Matching
                  </h1>
                  {savedConfig && (
                    <Badge
                      variant="outline"
                      className={
                        savedConfig.enabled
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 font-medium'
                          : 'bg-amber-50 text-amber-700 border-amber-200/80 font-medium'
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={`mr-1.5 inline-block w-2 h-2 rounded-full ${
                          savedConfig.enabled
                            ? 'bg-emerald-500 animate-pulse motion-reduce:animate-none'
                            : 'bg-amber-500'
                        }`}
                      />
                      {savedConfig.enabled
                        ? 'Đang bật Track B AI'
                        : 'Đang tạm tắt — chuyển thẳng Hàng chờ Admin'}
                    </Badge>
                  )}
                  {isDirty && (
                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-50 text-amber-800 font-medium"
                    >
                      Chưa lưu thay đổi
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-slate-600 mt-0.5 max-w-3xl">
                  Quản trị endpoint{' '}
                  <code className="text-xs font-semibold text-primary bg-accent px-1.5 py-0.5 rounded">/v1/systemone</code>
                  , trọng số xếp hạng và chính sách điều phối Track B tại runtime.
                </p>
              </div>
            </div>
          </div>

          {savedConfig?.updatedAt && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums shrink-0 bg-white border border-slate-200/80 rounded-lg px-3 py-1.5 shadow-xs">
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-slate-400">schedule</span>
              <span>Cập nhật gần nhất:</span>
              <span className="font-semibold text-slate-700">
                {new Date(savedConfig.updatedAt).toLocaleString('vi-VN')}
              </span>
            </div>
          )}
        </div>

        {isLoading ? (
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="space-y-2">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-4 w-96" />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Skeleton className="h-10 w-full md:col-span-2" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
              <p className="text-xs text-slate-600">
                Đang tải cấu hình System One...
              </p>
            </CardContent>
          </Card>
        ) : loadError && !savedConfig ? (
          <Alert
            data-testid="matching-config-load-error"
            variant="destructive"
            className="rounded-xl border-destructive/40 bg-destructive/5 p-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <AlertTitle className="text-sm font-semibold">
                  Không thể tải cấu hình AI Matching
                </AlertTitle>
                <AlertDescription className="text-xs sm:text-sm">
                  {loadError}
                </AlertDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void loadConfig()}
                className="shrink-0 bg-white border-destructive/40 text-destructive hover:bg-destructive/10"
              >
                Thử lại
              </Button>
            </div>
          </Alert>
        ) : (
          <form ref={formRef} onSubmit={handleSave} noValidate className="space-y-6">
            <Tabs
              value={activeTab}
              onValueChange={(value) => setActiveTab(value as MatchingConfigTab)}
              className="space-y-6"
            >
              <TabsList className="grid w-full grid-cols-1 sm:grid-cols-3 h-auto p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
                <TabsTrigger value="connection" className="py-2 text-sm font-medium rounded-lg">
                  <span>Kết nối &amp; Kiểm thử</span>
                  {connectionTabHasError && (
                    <span
                      aria-label="Tab có lỗi nhập liệu"
                      className="ml-1.5 inline-block w-2 h-2 rounded-full bg-destructive"
                    />
                  )}
                </TabsTrigger>
                <TabsTrigger value="policy" className="py-2 text-sm font-medium rounded-lg">
                  <span>Trọng số &amp; Điều phối</span>
                  {policyTabHasError && (
                    <span
                      aria-label="Tab có lỗi nhập liệu"
                      className="ml-1.5 inline-block w-2 h-2 rounded-full bg-destructive"
                    />
                  )}
                </TabsTrigger>
                <TabsTrigger value="prompt" className="py-2 text-sm font-medium rounded-lg">
                  <span>Prompt &amp; Tiêu chí</span>
                  {promptTabHasError && (
                    <span
                      aria-label="Tab có lỗi nhập liệu"
                      className="ml-1.5 inline-block w-2 h-2 rounded-full bg-destructive"
                    />
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent
                value="connection"
                forceMount
                className="space-y-6 data-[state=inactive]:hidden"
              >
                {/* Quick Presets */}
                <Card className="border-blue-100 bg-gradient-to-r from-blue-50/60 via-indigo-50/30 to-white shadow-xs overflow-hidden">
                  <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">auto_awesome</span>
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900">
                          Mẫu cấu hình nhanh chuẩn System One:
                        </div>
                        <p className="text-xs text-slate-600">
                          Chọn sẵn để điền nhanh Endpoint, Model, Timeout và Số ứng viên, sau đó bấm Kiểm tra kết nối ngay bên dưới trước khi Lưu.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => requestPreset('ollama-local')}
                        className="bg-white hover:bg-blue-50 hover:border-blue-200 text-xs font-medium shadow-2xs transition-all"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-primary">computer</span>
                        Ollama Local (d3:4b)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => requestPreset('ollama-docker')}
                        className="bg-white hover:bg-indigo-50 hover:border-indigo-200 text-xs font-medium shadow-2xs transition-all"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-indigo-600">deployed_code</span>
                        Ollama Docker (host.docker.internal)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => requestPreset('typesafe')}
                        className="bg-white hover:bg-teal-50 hover:border-teal-200 text-xs font-medium shadow-2xs transition-all"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-teal-600">cloud</span>
                        TypeSafe Cloud (jev-1.14.0)
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Section 1: Endpoint & Model */}
            <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
                    <span className="w-7 h-7 rounded-lg bg-accent text-primary flex items-center justify-center shrink-0">
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">neurology</span>
                    </span>
                    <span>Kết nối Hạ tầng AI (/v1/systemone)</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600">
                    Hỗ trợ mọi server triển khai schema POST /v1/systemone (local hoặc cloud).
                  </CardDescription>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 shrink-0">
                  <Switch
                    id="systemone-enabled-switch"
                    checked={form.enabled}
                    onCheckedChange={(checked) => {
                      if (!checked && form.enabled) {
                        setPendingDisableConfirm(true);
                        return;
                      }
                      setForm((prev) => ({ ...prev, enabled: checked }));
                    }}
                  />
                  <Label
                    htmlFor="systemone-enabled-switch"
                    className="cursor-pointer text-sm font-semibold text-slate-800"
                  >
                    Kích hoạt đánh giá AI (Track B — ghép tự động)
                  </Label>
                </div>
              </CardHeader>

              <Separator />

              <CardContent className="pt-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="systemone-endpoint-url" className="text-sm font-semibold text-slate-700">
                      Endpoint URL (chuẩn POST /v1/systemone) <span className="text-destructive">*</span>
                    </Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        id="systemone-endpoint-url"
                        value={form.endpointUrl}
                        aria-invalid={Boolean(fieldErrors.endpointUrl)}
                        aria-describedby={describedBy('systemone-endpoint-url', Boolean(fieldErrors.endpointUrl))}
                        onChange={(e) => {
                          clearFieldError('endpointUrl');
                          setTestResult(null);
                          setDiscoveredModels([]);
                          setDiscoveryMessage(null);
                          setForm((prev) => ({
                            ...prev,
                            endpointUrl: e.target.value,
                          }));
                        }}
                        placeholder="http://localhost:11434/v1/systemone"
                        className="tabular-nums text-sm"
                        required
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleDiscoverModels}
                        disabled={isDiscovering}
                        className="shrink-0 bg-white hover:bg-slate-50 text-xs font-medium"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1.5 text-primary">
                          {isDiscovering ? 'sync' : 'travel_explore'}
                        </span>
                        {isDiscovering
                          ? 'Đang quét...'
                          : 'Quét model Ollama (/api/tags)'}
                      </Button>
                    </div>
                    <p id="systemone-endpoint-url-hint" className="text-xs text-slate-600">
                      {isLocalDraft
                        ? 'Đang trỏ tới máy chủ cục bộ — không bắt buộc API Key.'
                        : 'Hỗ trợ mọi máy chủ tương thích chuẩn API /v1/systemone của FamiDoc.'}
                    </p>
                    {fieldErrors.endpointUrl && (
                      <p id="systemone-endpoint-url-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.endpointUrl}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="systemone-model-name" className="text-sm font-semibold text-slate-700">
                      Tên Model Decision <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="systemone-model-name"
                      value={form.modelName}
                      aria-invalid={Boolean(fieldErrors.modelName)}
                      aria-describedby={describedBy('systemone-model-name', Boolean(fieldErrors.modelName), false)}
                      onChange={(e) => {
                        clearFieldError('modelName');
                        setTestResult(null);
                        setForm((prev) => ({
                          ...prev,
                          modelName: e.target.value,
                        }));
                      }}
                      placeholder="d3:4b"
                      className="tabular-nums text-sm"
                      required
                    />
                    {fieldErrors.modelName && (
                      <p id="systemone-model-name-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.modelName}
                      </p>
                    )}
                    {discoveredModels.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-xs text-slate-600 mr-1">Gợi ý đã nạp:</span>
                        {discoveredModels.map((m) => (
                          <Button
                            key={m.name}
                            type="button"
                            size="sm"
                            variant={
                              form.modelName === m.name ? 'default' : 'outline'
                            }
                            onClick={() => {
                              setTestResult(null);
                              setForm((prev) => ({
                                ...prev,
                                modelName: m.name,
                              }));
                            }}
                            className={`h-8 px-2.5 text-xs tabular-nums rounded-md ${
                              form.modelName === m.name
                                ? 'bg-primary text-white'
                                : 'bg-white hover:bg-accent text-slate-700'
                            }`}
                          >
                            {m.name}
                            {m.parameterSize ? ` (${m.parameterSize})` : ''}
                          </Button>
                        ))}
                      </div>
                    )}
                    {discoveryMessage && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-md p-2">
                        {discoveryMessage}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="systemone-question-type" className="text-sm font-semibold text-slate-700">
                      Kiểu câu hỏi đánh giá (System One)
                    </Label>
                    <Select
                      value={form.questionType}
                      onValueChange={(value) => {
                        setTestResult(null);
                        setForm((prev) => ({
                          ...prev,
                          questionType: value as 'score' | 'noul',
                        }));
                      }}
                    >
                      <SelectTrigger
                        id="systemone-question-type"
                        aria-describedby="systemone-question-type-hint"
                        className="w-full bg-white text-sm"
                      >
                        <SelectValue placeholder="Chọn kiểu đánh giá" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="score">
                          score — Thang 5 mức tiếng Việt (chuẩn hóa theo bảng mô tả 0..4)
                        </SelectItem>
                        <SelectItem value="noul">
                          noul — Xác suất Đúng / Không phù hợp [0.00 .. 1.00]
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p id="systemone-question-type-hint" className="text-xs text-slate-600">
                      Khuyến nghị dùng{' '}
                      <span className="font-semibold text-slate-700">score</span>{' '}
                      để giữ độ phân biệt nhiều bậc cho công thức xếp hạng (mặc định 0.90 / 0.10).
                    </p>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="systemone-api-key" className="text-sm font-semibold text-slate-700">
                        Bearer API Key (Không bắt buộc cho Ollama local)
                      </Label>
                      <span id="systemone-api-key-hint" className="text-xs text-slate-600 tabular-nums">
                        {form.clearApiKey
                          ? 'Sẽ xóa key và chạy chế độ không xác thực'
                          : savedConfig?.hasApiKey
                            ? `Key đang lưu (${savedConfig.apiKeySource}): ${savedConfig.apiKeyMasked}`
                            : 'Chưa cấu hình key (chế độ không xác thực)'}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Input
                          id="systemone-api-key"
                          type={showApiKey ? 'text' : 'password'}
                          aria-describedby="systemone-api-key-hint"
                          value={form.apiKeyInput}
                          onChange={(e) => {
                            setTestResult(null);
                            setForm((prev) => ({
                              ...prev,
                              apiKeyInput: e.target.value,
                              clearApiKey: false,
                            }));
                          }}
                          placeholder={
                            savedConfig?.hasApiKey
                              ? 'Để trống nếu giữ nguyên key đang lưu'
                              : 'Để trống khi dùng Ollama local'
                          }
                          className="tabular-nums text-sm pr-10"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={showApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                          onClick={() => setShowApiKey((prev) => !prev)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0 text-slate-500 hover:text-slate-700"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                            {showApiKey ? 'visibility_off' : 'visibility'}
                          </span>
                        </Button>
                      </div>
                      {savedConfig?.hasApiKey && !form.clearApiKey && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setTestResult(null);
                            setForm((prev) => ({
                              ...prev,
                              apiKeyInput: '',
                              clearApiKey: true,
                            }));
                          }}
                          className="shrink-0 text-destructive border-destructive/30 hover:bg-destructive/10 text-xs font-medium"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1">delete</span>
                          Xóa key
                        </Button>
                      )}
                      {savedConfig?.hasApiKey && form.clearApiKey && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setTestResult(null);
                            setForm((prev) => ({
                              ...prev,
                              clearApiKey: false,
                            }));
                          }}
                          className="shrink-0 bg-white text-xs font-medium"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-slate-600">undo</span>
                          Hoàn tác xóa key
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

                {/* Dry-run Connection Test inside Tab 1 */}
                <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
                    <div className="space-y-1">
                      <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
                        <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">science</span>
                        </span>
                        <span>Kiểm tra kết nối &amp; Test thử chuẩn /v1/systemone</span>
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-600">
                        Gửi 2 hồ sơ bác sĩ giả lập (1 khớp chuyên khoa Tim mạch Quận 1, 1 lệch chuyên khoa) theo thông số đang nhập trước khi lưu.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleTestConnection}
                      disabled={isTesting}
                      className="border-primary/40 text-primary bg-primary/5 hover:bg-primary/10 font-semibold text-xs shrink-0 shadow-2xs"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1.5 text-primary">
                        {isTesting ? 'sync' : 'network_check'}
                      </span>
                      {isTesting
                        ? 'Đang gọi thử /v1/systemone...'
                        : 'Kiểm tra kết nối & Test thử'}
                    </Button>
                  </CardHeader>

                  {testResult && (
                    <>
                      <Separator />
                      <CardContent className="pt-5">
                        <Alert
                          data-testid="systemone-test-result"
                          variant={testResult.ok ? 'default' : 'destructive'}
                          className={
                            testResult.ok
                              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950 rounded-xl'
                              : 'border-destructive/40 bg-destructive/5 rounded-xl'
                          }
                        >
                          <div className="col-span-full space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className={`material-symbols-outlined text-[20px] ${
                                    testResult.ok ? 'text-emerald-600' : 'text-destructive'
                                  }`}
                                >
                                  {testResult.ok ? 'check_circle' : 'error'}
                                </span>
                                <AlertTitle className="mb-0 font-semibold text-sm">
                                  {testResult.ok
                                    ? 'Tương thích chuẩn System One — Phản hồi hợp lệ'
                                    : 'Kiểm tra kết nối thất bại'}
                                </AlertTitle>
                                {testResult.httpStatus !== null && (
                                  <Badge
                                    variant="outline"
                                    className="tabular-nums bg-white text-xs"
                                  >
                                    HTTP {testResult.httpStatus}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                                <span>
                                  Model phản hồi:{' '}
                                  <strong className="font-semibold text-slate-900 tabular-nums">
                                    {testResult.resolvedModel ?? testResult.modelName}
                                  </strong>
                                </span>
                                <span>
                                  Độ trễ:{' '}
                                  <strong className="font-semibold text-slate-900 tabular-nums">
                                    {testResult.latencyMs} ms
                                  </strong>
                                </span>
                              </div>
                            </div>

                            {testResult.errorMessage && (
                              <AlertDescription className="text-destructive text-xs">
                                {testResult.errorMessage}
                              </AlertDescription>
                            )}

                            {testResult.sampleScores.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                                {testResult.sampleScores.map((s) => {
                                  const scorePercent = Math.round(s.fitScore * 100);
                                  return (
                                    <div
                                      key={s.doctorId}
                                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-col justify-between gap-2.5"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="text-xs text-slate-700 space-y-0.5">
                                          <div className="font-semibold text-slate-900">
                                            {s.label}
                                          </div>
                                          {s.confidence !== undefined && (
                                            <div className="text-slate-600 tabular-nums text-xs">
                                              Độ tự tin: {(s.confidence * 100).toFixed(1)}%
                                            </div>
                                          )}
                                        </div>
                                        <div className="text-right tabular-nums shrink-0">
                                          <span className="text-base font-bold text-primary tabular-nums">
                                            {s.fitScore.toFixed(4)}
                                          </span>
                                          <div className="text-xs text-slate-600">
                                            Thang [0..1]
                                          </div>
                                        </div>
                                      </div>

                                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full ${
                                            s.fitScore >= 0.6
                                              ? 'bg-gradient-to-r from-primary to-indigo-600'
                                              : 'bg-amber-400'
                                          }`}
                                          style={{ width: `${scorePercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </Alert>
                      </CardContent>
                    </>
                  )}
                </Card>
              </TabsContent>

              <TabsContent
                value="policy"
                forceMount
                className="space-y-6 data-[state=inactive]:hidden"
              >
                {/* Section 2: Thresholds & Weights */}
            <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-900">
                  <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">tune</span>
                  </span>
                  <span>Trọng số &amp; Ngưỡng Hiệu năng</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-600">
                  Điều chỉnh giới hạn timeout, số ứng viên gửi mỗi phiên và trọng số cân bằng tải đối tác.
                </CardDescription>
              </CardHeader>

              <Separator />

              <CardContent className="pt-6 space-y-6">
                {/* Visual Ratio Indicator */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between text-xs font-medium gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block" />
                      <span className="font-semibold text-slate-800">
                        Độ phù hợp Model AI: {fitPercent}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-teal-500 inline-block" />
                      <span className="font-semibold text-slate-800">
                        Độ trống Slot / Cân bằng tải: {vacPercent}%
                      </span>
                    </div>
                    <Badge
                      aria-live="polite"
                      variant="outline"
                      className={`text-xs font-medium tabular-nums ${
                        isWeightsValid
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-destructive/40 bg-destructive/10 text-destructive'
                      }`}
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[14px] mr-1">
                        {isWeightsValid ? 'check_circle' : 'warning'}
                      </span>
                      Tổng: {Number.isFinite(weightsSum) ? weightsSum.toFixed(2) : '—'} / 1.00
                    </Badge>
                  </div>

                  {/* Dual ProgressBar */}
                  <div
                    role="progressbar"
                    aria-label="Tỷ trọng độ phù hợp Model AI và độ trống slot"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={fitPercent}
                    aria-valuetext={`Model AI ${fitPercent}%, Độ trống slot ${vacPercent}%`}
                    className="w-full h-3 rounded-full bg-slate-200 overflow-hidden flex"
                  >
                    <div
                      className="h-full bg-gradient-to-r from-primary to-indigo-600 transition-all duration-300"
                      style={{ width: `${fitPercent}%` }}
                      title={`Độ phù hợp AI: ${fitPercent}%`}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
                      style={{ width: `${vacPercent}%` }}
                      title={`Độ trống slot: ${vacPercent}%`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="systemone-timeout" className="text-sm font-semibold text-slate-700">
                      Timeout (ms)
                    </Label>
                    <Input
                      id="systemone-timeout"
                      type="number"
                      min={1000}
                      max={120000}
                      step={500}
                      value={form.timeoutMs}
                      aria-invalid={Boolean(fieldErrors.timeoutMs)}
                      aria-describedby={describedBy('systemone-timeout', Boolean(fieldErrors.timeoutMs))}
                      onChange={(e) => {
                        clearFieldError('timeoutMs');
                        setForm((prev) => ({
                          ...prev,
                          timeoutMs: e.target.value,
                        }));
                      }}
                      className="tabular-nums text-sm"
                    />
                    <p id="systemone-timeout-hint" className="text-xs text-slate-600">
                      Local nên đặt 20000–30000
                    </p>
                    {fieldErrors.timeoutMs && (
                      <p id="systemone-timeout-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.timeoutMs}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="systemone-max-candidates" className="text-sm font-semibold text-slate-700">
                      Ứng viên tối đa / lượt
                    </Label>
                    <Input
                      id="systemone-max-candidates"
                      type="number"
                      min={1}
                      max={30}
                      value={form.maxCandidates}
                      aria-invalid={Boolean(fieldErrors.maxCandidates)}
                      aria-describedby={describedBy('systemone-max-candidates', Boolean(fieldErrors.maxCandidates))}
                      onChange={(e) => {
                        clearFieldError('maxCandidates');
                        setForm((prev) => ({
                          ...prev,
                          maxCandidates: e.target.value,
                        }));
                      }}
                      className="tabular-nums text-sm"
                    />
                    <p id="systemone-max-candidates-hint" className="text-xs text-slate-600">
                      Khuyến nghị 8–10 cho local
                    </p>
                    {fieldErrors.maxCandidates && (
                      <p id="systemone-max-candidates-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.maxCandidates}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="systemone-min-fit" className="text-sm font-semibold text-slate-700">
                      Ngưỡng phù hợp tối thiểu
                    </Label>
                    <Input
                      id="systemone-min-fit"
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={form.minFitThreshold}
                      aria-invalid={Boolean(fieldErrors.minFitThreshold)}
                      aria-describedby={describedBy('systemone-min-fit', Boolean(fieldErrors.minFitThreshold))}
                      onChange={(e) => {
                        clearFieldError('minFitThreshold');
                        setForm((prev) => ({
                          ...prev,
                          minFitThreshold: e.target.value,
                        }));
                      }}
                      className="tabular-nums text-sm"
                    />
                    <p id="systemone-min-fit-hint" className="text-xs text-slate-600">
                      Dưới ngưỡng vào Hàng chờ Admin (thang 0–4: mức 2 ≈ 0.50, mức 3 ≈ 0.75)
                    </p>
                    {fieldErrors.minFitThreshold && (
                      <p id="systemone-min-fit-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.minFitThreshold}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-blue-100 bg-blue-50/30 p-3 shadow-2xs">
                    <Label htmlFor="systemone-fit-weight" className="text-sm font-semibold text-blue-900">
                      Trọng số điểm Model
                    </Label>
                    <Input
                      id="systemone-fit-weight"
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={form.fitWeight}
                      aria-invalid={Boolean(fieldErrors.fitWeight) || !isWeightsValid}
                      aria-describedby={describedBy('systemone-fit-weight', Boolean(fieldErrors.fitWeight))}
                      onChange={(e) => handleWeightChange('fitWeight', e.target.value)}
                      className="tabular-nums text-sm font-semibold text-primary"
                    />
                    <p id="systemone-fit-weight-hint" className="text-xs text-primary">Mặc định 0.90</p>
                    {fieldErrors.fitWeight && (
                      <p id="systemone-fit-weight-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.fitWeight}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-teal-100 bg-teal-50/30 p-3 shadow-2xs">
                    <Label htmlFor="systemone-vacancy-weight" className="text-sm font-semibold text-teal-900">
                      Trọng số độ trống slot
                    </Label>
                    <Input
                      id="systemone-vacancy-weight"
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={form.vacancyWeight}
                      aria-invalid={Boolean(fieldErrors.vacancyWeight) || !isWeightsValid}
                      aria-describedby={describedBy('systemone-vacancy-weight', Boolean(fieldErrors.vacancyWeight))}
                      onChange={(e) => handleWeightChange('vacancyWeight', e.target.value)}
                      className="tabular-nums text-sm font-semibold text-teal-700"
                    />
                    <p
                      id="systemone-vacancy-weight-hint"
                      role={!isWeightsValid ? 'alert' : undefined}
                      className={`text-xs tabular-nums ${
                        isWeightsValid
                          ? 'text-teal-800'
                          : 'text-destructive font-semibold'
                      }`}
                    >
                      Tổng 2 trọng số:{' '}
                      {Number.isFinite(weightsSum)
                        ? weightsSum.toFixed(2)
                        : '—'}{' '}
                      (cần 1.00)
                    </p>
                    {fieldErrors.vacancyWeight && (
                      <p id="systemone-vacancy-weight-error" role="alert" className="text-xs text-destructive font-medium">
                        {fieldErrors.vacancyWeight}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

                <MatchingPolicySection
                  form={form}
                  setForm={setForm}
                  fieldErrors={fieldErrors}
                  clearFieldError={clearFieldError}
                />
              </TabsContent>

              <TabsContent
                value="prompt"
                forceMount
                className="space-y-6 data-[state=inactive]:hidden"
              >
                <PromptCriteriaSection
                  form={form}
                  setForm={setForm}
                  fieldErrors={fieldErrors}
                  clearFieldError={clearFieldError}
                />
              </TabsContent>
            </Tabs>

            {/* Unified Form Action Bar across all 3 tabs */}
            {!isDirty ? (
              <div
                data-testid="matching-config-form-footer"
                className="rounded-xl border border-slate-200 bg-slate-50/80 py-4 px-6 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
              >
                <span className="text-xs text-slate-600">
                  Thay đổi chỉ có hiệu lực trên toàn hệ thống sau khi bấm Lưu cấu hình.
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleReset}
                    disabled={isSaving || !isDirty}
                    className="bg-white hover:bg-slate-50 text-xs font-medium"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-slate-500">undo</span>
                    Khôi phục giá trị đã lưu
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSaving}
                    className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1.5">save</span>
                    {isSaving ? 'Đang lưu cấu hình...' : 'Lưu cấu hình'}
                  </Button>
                </div>
              </div>
            ) : (
              <div
                data-testid="matching-config-sticky-bar"
                className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-xs"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-amber-900">
                  <span aria-hidden="true" className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Bạn có thay đổi chưa lưu (Ctrl+S để lưu nhanh)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleReset}
                    disabled={isSaving}
                    className="bg-white text-xs font-medium"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1 text-slate-500">undo</span>
                    Khôi phục giá trị đã lưu
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSaving}
                    className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] mr-1.5">save</span>
                    {isSaving ? 'Đang lưu cấu hình...' : 'Lưu cấu hình'}
                  </Button>
                </div>
              </div>
            )}
          </form>
        )}

        <AlertDialog
          open={pendingDisableConfirm}
          onOpenChange={setPendingDisableConfirm}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Tạm tắt đánh giá AI cho Track B?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Khi tắt và lưu cấu hình, toàn bộ hồ sơ gia đình mới sẽ bỏ qua bước chấm điểm AI và chuyển thẳng vào Hàng chờ Admin xử lý thủ công.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Giữ nguyên đang bật</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  setForm((prev) => ({ ...prev, enabled: false }));
                  setPendingDisableConfirm(false);
                }}
              >
                Xác nhận tạm tắt
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog
          open={pendingPreset !== null}
          onOpenChange={(open) => {
            if (!open) setPendingPreset(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Áp dụng mẫu cấu hình nhanh?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Bạn đang có các thay đổi chưa lưu. Áp dụng mẫu này sẽ ghi đè Endpoint, Model, Timeout và API Key hiện tại trên biểu mẫu.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Hủy</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (pendingPreset) {
                    applyPreset(pendingPreset);
                    setPendingPreset(null);
                  }
                }}
              >
                Ghi đè theo mẫu
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardPageShell>
  );
}
