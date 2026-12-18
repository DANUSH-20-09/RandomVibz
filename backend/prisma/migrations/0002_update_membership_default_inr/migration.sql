-- Align MembershipConfig INR default with ₹200 (20000 paise) regional pricing
ALTER TABLE "MembershipConfig" ALTER COLUMN "pricePaiseInr" SET DEFAULT 20000;
