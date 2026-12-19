"""Guarded Sydney code release. Read-only preflight unless --apply is supplied."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import uuid
import zipfile

import boto3


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("--account", required=True, help="Expected personal AWS account ID")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    body = args.package.read_bytes()
    with zipfile.ZipFile(args.package) as z:
        for filename in ("index.js", "dist/index.html", "dist/sw.js",
                         "dist/.well-known/assetlinks.json", "dist/manifest.webmanifest"):
            require(filename in z.namelist(), "Missing " + filename)
    sha = hashlib.sha256(body)
    signature = base64.b64encode(sha.digest()).decode()
    region, stack = "ap-southeast-2", "warmlink-personal"
    session = boto3.Session(region_name=region)
    account = session.client("sts").get_caller_identity()["Account"]
    require(account == args.account, "Unexpected AWS identity")
    cf, s3, fn = (session.client(x) for x in ("cloudformation", "s3", "lambda"))
    describe = lambda: cf.describe_stacks(StackName=stack)["Stacks"][0]
    config = lambda: fn.get_function_configuration(FunctionName=stack + "-site")
    def ids():
        return {r["LogicalResourceId"]: r["PhysicalResourceId"] for r in
                cf.list_stack_resources(StackName=stack)["StackResourceSummaries"]
                if r["LogicalResourceId"] in ("Data","Users","Client","Site","Endpoint","OwnerAlerts")}
    state = describe()
    role = "arn:aws:iam::" + account + ":role/" + stack + "-CodeRelease"
    require(state.get("RoleARN") == role, "Check the dedicated CloudFormation service role")
    require(state["StackStatus"] in ("UPDATE_COMPLETE", "UPDATE_ROLLBACK_COMPLETE"), "Stack busy")
    policy = json.loads(cf.get_stack_policy(StackName=stack)["StackPolicyBody"])
    before = ids()
    require(len(before) == 6 and any(rule.get("Effect") == "Deny" and
            set(rule["Action"]) >= {"Update:Replace","Update:Delete"} and
            set(rule["Resource"]) >= {"LogicalResourceId/"+item for item in before}
            for rule in policy["Statement"]), "Missing stack protection")
    p = {q["ParameterKey"]:q["ParameterValue"] for q in state["Parameters"]}
    bucket = p["ReleaseBucket"]
    require(bucket.startswith("warmlink-release-"+account+"-"), "Unexpected bucket")
    previous = p["ReleaseKey"]
    require(previous.startswith("stable/"), "Check rollback key")
    saved = s3.get_object(Bucket=bucket, Key=previous)["Body"].read()
    previous_hash = base64.b64encode(hashlib.sha256(saved).digest()).decode()
    require(previous_hash == config()["CodeSha256"], "Stack and live code differ. Investigate first.")
    key = "stable/app-" + sha.hexdigest()[:16] + ".zip"
    print("Active", previous, "candidate", key, "SHA-256", sha.hexdigest())
    if signature == previous_hash:
        print("Already live")
        return
    if not args.apply:
        print("Preflight passed. Review the artifact before using --apply.")
        return
    try:
        s3.put_object(Bucket=bucket, Key=key, Body=body, IfNoneMatch="*", ChecksumSHA256=signature)
    except s3.exceptions.ClientError as error:
        if error.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
            raise
    require(hashlib.sha256(s3.get_object(Bucket=bucket,Key=key)["Body"].read()).digest() == sha.digest(),
            "Upload verification failed")
    params = [{"ParameterKey":k,"ParameterValue":key} if k=="ReleaseKey"
              else {"ParameterKey":k,"UsePreviousValue":True} for k in p]
    name = "WarmLink-" + uuid.uuid4().hex
    req = dict(StackName=stack, ChangeSetName=name)
    cf.create_change_set(**req, ChangeSetType="UPDATE", RoleARN=role, UsePreviousTemplate=True,
                         Parameters=params, Capabilities=state["Capabilities"])
    cf.get_waiter("change_set_create_complete").wait(**req)
    plan = cf.describe_change_set(**req)
    allowed = {"Site":"Code","GuideReview":"Targets","AllowGuideReview":"SourceArn","Endpoint":"TargetFunctionArn"}
    require(not plan.get("NextToken"), "Plan too large")
    changes = [c["ResourceChange"] for c in plan["Changes"]]
    require(any(c["LogicalResourceId"]=="Site" and c["Replacement"]=="False" for c in changes),
            "Expected in-place function update")
    for c in changes:
        item = c["LogicalResourceId"]
        require(item in allowed and c["Action"]=="Modify" and c["Replacement"]!="True"
                and {d["Target"].get("Name") for d in c["Details"]} == {allowed[item]}
                and (item=="Site" or all(d["Evaluation"]=="Dynamic" for d in c["Details"])),
                "Unexpected resource change. Inspect " + name)
    require(config()["CodeSha256"]==previous_hash and ids()==before, "Deployment changed while planning")
    cf.execute_change_set(**req)
    cf.get_waiter("stack_update_complete").wait(StackName=stack)
    require(ids()==before and config()["CodeSha256"]==signature and
            any(q["ParameterKey"]=="ReleaseKey" and q["ParameterValue"]==key for q in describe()["Parameters"]),
            "Check stack, release pointer and resource IDs before continuing")
    print("Release verified. Test the live site and a fresh synthetic room.")


if __name__ == "__main__":
    main()
