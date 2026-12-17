export type Role = "ADMIN" | "LAB_STAFF" | "ANALYST" | "REVIEWER";

export type SessionUser = {
  id: number;
  email: string;
  fullName: string;
  role: Role;
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type Paginated<T> = {
  data: T[];
  meta: PaginationMeta;
};

export type SampleStatus =
  | "REGISTERED"
  | "TESTS_ASSIGNED"
  | "IN_TESTING"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REPORT_GENERATED";

export type SamplePriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type SampleTestStatus =
  | "ASSIGNED"
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "CORRECTION_REQUESTED";

export type Customer = {
  id: number;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TestDataType = "NUMERIC" | "TEXT" | "QUALITATIVE";

export type SnapshotParameter = {
  name: string;
  unit: string | null;
  dataType: TestDataType;
  minValue: string | null;
  maxValue: string | null;
  options: string[] | null;
  sortOrder: number;
};

export type Sample = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  customer: { id: number; name: string };
  customerSampleRef: string | null;
  collectionDate: string;
  receivedDate: string;
  sampleType: string;
  quantity: string;
  unit: string;
  condition: string | null;
  priority: SamplePriority;
  remarks: string | null;
  status: SampleStatus;
  version: number;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: number; fullName: string };
  staff: { id: number; fullName: string } | null;
  reviewer: { id: number; fullName: string } | null;
};

export type SampleTest = {
  id: number;
  status: SampleTestStatus;
  version: number;
  testDefinitionId: number;
  snapshotCode: string;
  snapshotName: string;
  snapshotMethod: string | null;
  parameterSnapshot: SnapshotParameter[];
  analyst: { id: number; fullName: string; email: string };
  assignedBy: { id: number; fullName: string };
  assignedAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  supersedesId: number | null;
  supersededAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SampleDetail = Sample & {
  tests: SampleTest[];
};

export type TestListItem = SampleTest & {
  sample: { id: number; code: string; name: string; status: SampleStatus };
  hasResult: boolean;
  outOfSpecCount: number;
};

export type ResultValue = {
  id: number;
  parameterName: string;
  unit: string | null;
  dataType: TestDataType;
  minValue: string | null;
  maxValue: string | null;
  valueText: string;
  valueNumeric: string | null;
  isOutOfSpec: boolean;
  sortOrder: number;
};

export type TestResult = {
  id: number;
  sampleTestId: number;
  observations: string | null;
  version: number;
  enteredBy: { id: number; fullName: string };
  values: ResultValue[];
  createdAt: string;
  updatedAt: string;
};

export type ResultRevision = {
  id: number;
  revisionNumber: number;
  decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUESTED" | null;
  comment: string | null;
  submittedBy: { id: number; fullName: string };
  submittedAt: string;
  reviewer: { id: number; fullName: string } | null;
  decidedAt: string | null;
  snapshot: {
    observations: string | null;
    values: Array<{
      parameterName: string;
      unit: string | null;
      dataType: TestDataType;
      minValue?: string | null;
      maxValue?: string | null;
      valueText: string;
      valueNumeric: string | null;
      isOutOfSpec: boolean;
      sortOrder: number;
    }>;
  };
};

export type TestDetail = SampleTest & {
  sample: { id: number; code: string; name: string; status: SampleStatus };
  result: TestResult | null;
  revisions: ResultRevision[];
};

export type TestDefinition = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  method: string | null;
  isActive: boolean;
  deactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  parameters: Array<{
    id: number;
    name: string;
    unit: string | null;
    dataType: TestDataType;
    minValue: string | null;
    maxValue: string | null;
    options: string[] | null;
    sortOrder: number;
  }>;
};

export type UserAccount = {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ActivityLog = {
  id: number;
  actorId: number | null;
  actor: { id: number; email: string; fullName: string } | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
};

export type Attachment = {
  id: number;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy?: { id: number; fullName: string };
};
