import {
  customerCreateSchema,
  customerUpdateSchema,
} from "../../src/modules/customers/customer.schema";
import {
  testDefinitionCreateSchema,
  testDefinitionUpdateSchema,
} from "../../src/modules/test-definitions/test-definition.schema";
import {
  userCreateSchema,
  userUpdateSchema,
} from "../../src/modules/users/user.schema";

const numericParameter = {
  name: "Lead",
  unit: "mg/kg",
  dataType: "NUMERIC" as const,
  minValue: "0",
  maxValue: "5.5",
};

describe("test definition schemas", () => {
  const base = {
    code: "e2e-metals",
    name: "Metals panel",
    method: "ICP-MS",
    parameters: [numericParameter],
  };

  it("accepts a valid definition and normalises the code to upper case", () => {
    const parsed = testDefinitionCreateSchema.parse(base);
    expect(parsed.code).toBe("E2E-METALS");
    expect(parsed.parameters[0]?.minValue).toBe("0");
  });

  it("accepts text parameters without limits", () => {
    const parsed = testDefinitionCreateSchema.parse({
      ...base,
      parameters: [{ name: "Appearance", dataType: "TEXT", unit: "" }],
    });
    expect(parsed.parameters[0]?.minValue).toBeUndefined();
  });

  it("rejects numeric parameters without limits", () => {
    const result = testDefinitionCreateSchema.safeParse({
      ...base,
      parameters: [{ name: "Lead", dataType: "NUMERIC", minValue: 0 }],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      expect(paths).toContain("parameters.0.maxValue");
    }
  });

  it("rejects a minimum greater than the maximum using exact decimals", () => {
    const result = testDefinitionCreateSchema.safeParse({
      ...base,
      parameters: [
        { name: "Lead", dataType: "NUMERIC", minValue: "5.500001", maxValue: "5.5" },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("compares high-precision decimals without floating point rounding", () => {
    const result = testDefinitionCreateSchema.safeParse({
      ...base,
      parameters: [
        {
          name: "Trace",
          dataType: "NUMERIC",
          minValue: "999999999999.999999",
          maxValue: "999999999999.999998",
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects limits on text parameters", () => {
    const result = testDefinitionCreateSchema.safeParse({
      ...base,
      parameters: [
        { name: "Appearance", dataType: "TEXT", minValue: "0", maxValue: "1" },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      expect(paths).toContain("parameters.0.minValue");
      expect(paths).toContain("parameters.0.maxValue");
    }
  });

  it("rejects duplicate parameter names ignoring case", () => {
    const result = testDefinitionCreateSchema.safeParse({
      ...base,
      parameters: [numericParameter, { ...numericParameter, name: "lead" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty parameter lists and more than 6 decimal places", () => {
    expect(
      testDefinitionCreateSchema.safeParse({ ...base, parameters: [] }).success,
    ).toBe(false);
    expect(
      testDefinitionCreateSchema.safeParse({
        ...base,
        parameters: [
          { name: "Lead", dataType: "NUMERIC", minValue: "0", maxValue: "1.1234567" },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields and an immutable code on update", () => {
    expect(testDefinitionUpdateSchema.safeParse({ code: "NEW" }).success).toBe(false);
    expect(testDefinitionUpdateSchema.safeParse({ isActive: false }).success).toBe(true);
  });
});

describe("user schemas", () => {
  const valid = {
    email: "New.User@Example.com",
    fullName: "New User",
    password: "StrongPass123",
    role: "ANALYST",
  };

  it("normalises email and accepts a strong password", () => {
    const parsed = userCreateSchema.parse(valid);
    expect(parsed.email).toBe("new.user@example.com");
  });

  it("rejects weak passwords", () => {
    for (const password of ["short1", "alllettersonly", "1234567890"]) {
      expect(userCreateSchema.safeParse({ ...valid, password }).success).toBe(false);
    }
  });

  it("rejects unknown fields on create and update", () => {
    expect(userCreateSchema.safeParse({ ...valid, isAdmin: true }).success).toBe(false);
    expect(userUpdateSchema.safeParse({ passwordHash: "x" }).success).toBe(false);
  });

  it("allows partial updates", () => {
    expect(userUpdateSchema.safeParse({}).success).toBe(true);
    expect(userUpdateSchema.safeParse({ isActive: false }).success).toBe(true);
  });
});

describe("customer schemas", () => {
  it("accepts required name and blank optional email", () => {
    const parsed = customerCreateSchema.parse({ name: "Acme Foods", email: "" });
    expect(parsed.email).toBe("");
  });

  it("rejects an invalid email", () => {
    expect(
      customerCreateSchema.safeParse({ name: "Acme Foods", email: "nope" }).success,
    ).toBe(false);
  });

  it("allows clearing optional fields with null and rejects unknown fields", () => {
    expect(
      customerUpdateSchema.safeParse({ contactName: null, address: null }).success,
    ).toBe(true);
    expect(customerUpdateSchema.safeParse({ country: "IN" }).success).toBe(false);
  });
});
