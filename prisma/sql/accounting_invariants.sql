-- Enforce single-sided, positive ledger lines
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_ledger_entry_single_sided'
  ) THEN
    ALTER TABLE ledger_entries
      ADD CONSTRAINT chk_ledger_entry_single_sided
      CHECK (
        "debitPaise" >= 0
        AND "creditPaise" >= 0
        AND (
          ("debitPaise" > 0 AND "creditPaise" = 0)
          OR ("creditPaise" > 0 AND "debitPaise" = 0)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_bill_allocation_positive'
  ) THEN
    ALTER TABLE bill_allocations
      ADD CONSTRAINT chk_bill_allocation_positive
      CHECK ("amountPaise" > 0);
  END IF;
END $$;

-- Enforce balanced vouchers at transaction commit (SUM(debit) = SUM(credit) > 0, >= 2 lines)
CREATE OR REPLACE FUNCTION check_voucher_balanced() RETURNS TRIGGER AS $$
DECLARE
  v_id TEXT;
  v_debit BIGINT;
  v_credit BIGINT;
  v_count INT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_id := OLD."voucherId";
    IF NOT EXISTS (SELECT 1 FROM vouchers WHERE id = v_id) THEN
      RETURN NULL;
    END IF;
  ELSIF TG_TABLE_NAME = 'vouchers' THEN
    v_id := NEW.id;
  ELSE
    v_id := NEW."voucherId";
  END IF;

  SELECT COALESCE(SUM("debitPaise"), 0), COALESCE(SUM("creditPaise"), 0), COUNT(*)
    INTO v_debit, v_credit, v_count
    FROM ledger_entries
   WHERE "voucherId" = v_id;

  IF v_count < 2 THEN
    RAISE EXCEPTION 'Voucher % must have at least 2 ledger entries (found %)', v_id, v_count;
  END IF;

  IF v_debit <= 0 THEN
    RAISE EXCEPTION 'Voucher % total debit must be > 0', v_id;
  END IF;

  IF v_debit <> v_credit THEN
    RAISE EXCEPTION 'Unbalanced voucher %: total debit (%) <> total credit (%)', v_id, v_debit, v_credit;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_vouchers_balanced ON vouchers;
CREATE CONSTRAINT TRIGGER trg_vouchers_balanced
  AFTER INSERT ON vouchers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_voucher_balanced();

DROP TRIGGER IF EXISTS trg_ledger_entries_balanced ON ledger_entries;
CREATE CONSTRAINT TRIGGER trg_ledger_entries_balanced
  AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_voucher_balanced();

-- Enforce immutability of tax-posted vouchers, ledger entries, and bill allocations
-- Unposted vouchers (taxPostedAt IS NULL) may be edited or deleted.
CREATE OR REPLACE FUNCTION prevent_posted_voucher_mutation() RETURNS TRIGGER AS $$
DECLARE
  v_is_posted BOOLEAN := FALSE;
BEGIN
  IF TG_TABLE_NAME = 'vouchers' THEN
    v_is_posted := (OLD."taxPostedAt" IS NOT NULL);
  ELSIF TG_TABLE_NAME = 'ledger_entries' THEN
    SELECT ("taxPostedAt" IS NOT NULL)
      INTO v_is_posted
      FROM vouchers
     WHERE id = OLD."voucherId";
  ELSIF TG_TABLE_NAME = 'bill_allocations' THEN
    SELECT EXISTS (
      SELECT 1
        FROM vouchers
       WHERE id IN (OLD."sourceVoucherId", OLD."targetVoucherId")
         AND "taxPostedAt" IS NOT NULL
    ) INTO v_is_posted;
  END IF;

  IF COALESCE(v_is_posted, FALSE) THEN
    RAISE EXCEPTION 'Posted vouchers, ledger entries, and bill allocations are immutable and cannot be edited or deleted (table: %)', TG_TABLE_NAME;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_vouchers_immutable ON vouchers;
CREATE TRIGGER trg_vouchers_immutable
  BEFORE UPDATE OR DELETE ON vouchers
  FOR EACH ROW
  EXECUTE FUNCTION prevent_posted_voucher_mutation();

DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION prevent_posted_voucher_mutation();

DROP TRIGGER IF EXISTS trg_bill_allocations_immutable ON bill_allocations;
CREATE TRIGGER trg_bill_allocations_immutable
  BEFORE UPDATE OR DELETE ON bill_allocations
  FOR EACH ROW
  EXECUTE FUNCTION prevent_posted_voucher_mutation();

-- Phase 2: Prevent negative accessory stock quantity
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_item_stock_qty_non_negative'
  ) THEN
    ALTER TABLE item_masters
      ADD CONSTRAINT chk_item_stock_qty_non_negative
      CHECK ("stockQty" >= 0);
  END IF;
END $$;

-- Phase 2: Prevent selling an IMEI twice at the DB layer
CREATE OR REPLACE FUNCTION check_phone_unit_status_transition() RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'SOLD' AND NEW.status = 'SOLD' THEN
    RAISE EXCEPTION 'IMEI % is already SOLD and cannot be sold twice', OLD.imei;
  END IF;
  IF OLD.status = 'RETURNED_TO_SUPPLIER' AND NEW.status = 'SOLD' THEN
    RAISE EXCEPTION 'IMEI % was returned to supplier and cannot be sold', OLD.imei;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_phone_unit_status ON phone_units;
CREATE TRIGGER trg_phone_unit_status
  BEFORE UPDATE OF status, "saleVoucherId" ON phone_units
  FOR EACH ROW
  EXECUTE FUNCTION check_phone_unit_status_transition();
