#!/bin/bash
ummJsonSchemaUrl=`jq '.ummJsonSchemaUrl' ./static.config.json`
ummJsonSchemaUrl=${ummJsonSchemaUrl//\"/}
stage=$bamboo_STAGE_NAME
if [ "$stage" == "prod" ]; then
  stage=""
fi
if [[ "$stage" == "sit" || "$stage" == "uat" ]]; then
  stage="${stage}."
fi
ummC() {
    echo "Downloading ummC"
    #Reads version number
    schema_version=`jq '.ummVersions.ummC' ./static.config.json`
    schema_version=${schema_version//\"/}
    echo ummC schema version=${schema_version}
    #Download
    downloadURL="https://cdn.${stage}earthdata.nasa.gov/umm/collection/v${schema_version}/umm-c-json-schema.json"
    echo "download URL=${downloadURL}"
    curl -fsSL "${downloadURL}" > umm-c-json-schema-temp.json
    if [ $? -ne 0 ]; then
      echo "Failed downloading umm-c-json-schema.json"
      exit 1
    fi
    ummCWithSchemaUrl=$(jq --arg ummJsonSchemaUrl "$ummJsonSchemaUrl" '."$schema" = $ummJsonSchemaUrl' umm-c-json-schema-temp.json) || { echo "Failed setting \$schema on umm-c-json-schema.json"; exit 1; }
    echo "${ummCWithSchemaUrl}" > umm-c-json-schema.json
    downloadURL="https://cdn.${stage}earthdata.nasa.gov/umm/collection/v${schema_version}/umm-cmn-json-schema.json"
    echo "download URL=${downloadURL}"
    curl -fsSL "${downloadURL}" > umm-cmn-json-schema-temp.json
    if [ $? -ne 0 ]; then
      echo "Failed downloading umm-cmn-json-schema.json"
      exit 1
    fi
    #Remove key '$schema' of the common file because it would overwrite the same key in the main file
    ummCmnWithoutSchemaKey=$(jq 'del(."$schema")' umm-cmn-json-schema-temp.json) || { echo "Failed removing \$schema key from umm-cmn-json-schema.json"; exit 1; }
    echo "${ummCmnWithoutSchemaKey}" > umm-cmn-json-schema.json
    #Merge and create js file
    merged=$(jq -s '.[0] * .[1]' umm-c-json-schema.json umm-cmn-json-schema.json) || { echo "Failed merging umm-c and umm-cmn schemas"; exit 1; }
    echo "const ummCSchema = ${merged}" > ummCSchema-temp.js
    echo "$(echo "export default ummCSchema")" >> ummCSchema-temp.js
    #Replace pointers to the common file, both directions -- umm-cmn can also $ref back into umm-c
    sed -E 's/umm-c(mn)?-json-schema\.json#/#/g' ummCSchema-temp.js > ummCSchema.js
    #Fail if any $ref points into a file we didn't merge above
    if grep -qE '"\$ref": *"[^#]' ummCSchema.js; then
      echo "ummCSchema.js has a \$ref into a file we don't merge:"
      grep -nE '"\$ref": *"[^#]' ummCSchema.js
      exit 1
    fi
}

ummS() {
    echo "Downloading ummS"
    #Reads version number
    schema_version=`jq '.ummVersions.ummS' ./static.config.json`
    schema_version=${schema_version//\"/}
    echo ummS schema version=${schema_version}
    #Download
    downloadURL="https://cdn.${stage}earthdata.nasa.gov/umm/service/v${schema_version}/umm-s-json-schema.json"
    echo "download URL=${downloadURL}"
    curl -fsSL "${downloadURL}" > umm-s-json-schema-temp.json
    if [ $? -ne 0 ]; then
      echo "Failed downloading umm-s-json-schema.json"
      exit 1
    fi
    ummSWithSchemaUrl=$(jq --arg ummJsonSchemaUrl "$ummJsonSchemaUrl" '."$schema" = $ummJsonSchemaUrl' umm-s-json-schema-temp.json) || { echo "Failed setting \$schema on umm-s-json-schema.json"; exit 1; }
    echo "${ummSWithSchemaUrl}" > umm-s-json-schema.json
    #Create js file
    ummSFormatted=$(jq '.' umm-s-json-schema.json) || { echo "Failed formatting umm-s-json-schema.json"; exit 1; }
    echo "const ummSSchema = ${ummSFormatted}" > ummSSchema.js
    echo "$(echo "export default ummSSchema")" >> ummSSchema.js
    #Fail if any $ref points into a file we don't account for
    if grep -qE '"\$ref": *"[^#]' ummSSchema.js; then
      echo "ummSSchema.js has a \$ref into a file we don't merge:"
      grep -nE '"\$ref": *"[^#]' ummSSchema.js
      exit 1
    fi
}

ummV() {
    echo "Downloading ummV"
    #Reads version number
    schema_version=`jq '.ummVersions.ummV' ./static.config.json`
    schema_version=${schema_version//\"/}
    echo ummV schema version=${schema_version}
    #Download
    downloadURL="https://cdn.${stage}earthdata.nasa.gov/umm/variable/v${schema_version}/umm-var-json-schema.json"
    echo "download URL=${downloadURL}"
    curl -fsSL "${downloadURL}" > umm-var-json-schema-temp.json
    if [ $? -ne 0 ]; then
      echo "Failed downloading umm-var-json-schema.json"
      exit 1
    fi
    ummVarWithSchemaUrl=$(jq --arg ummJsonSchemaUrl "$ummJsonSchemaUrl" '."$schema" = $ummJsonSchemaUrl' umm-var-json-schema-temp.json) || { echo "Failed setting \$schema on umm-var-json-schema.json"; exit 1; }
    echo "${ummVarWithSchemaUrl}" > umm-var-json-schema.json
    #Create js file
    ummVarFormatted=$(jq '.' umm-var-json-schema.json) || { echo "Failed formatting umm-var-json-schema.json"; exit 1; }
    echo "const ummVarSchema = ${ummVarFormatted}" > ummVarSchema.js
    echo "$(echo "export default ummVarSchema")" >> ummVarSchema.js
    #Fail if any $ref points into a file we don't account for
    if grep -qE '"\$ref": *"[^#]' ummVarSchema.js; then
      echo "ummVarSchema.js has a \$ref into a file we don't merge:"
      grep -nE '"\$ref": *"[^#]' ummVarSchema.js
      exit 1
    fi
}

ummT() {
    echo "Downloading ummT"
    #Reads version number
    schema_version=`jq '.ummVersions.ummT' ./static.config.json`
    schema_version=${schema_version//\"/}
    echo ummT schema version=${schema_version}
    #Download
    downloadURL="https://cdn.${stage}earthdata.nasa.gov/umm/tool/v${schema_version}/umm-t-json-schema.json"
    echo "download URL=${downloadURL}"
    curl -fsSL "${downloadURL}" > umm-t-json-schema-temp.json
    if [ $? -ne 0 ]; then
      echo "Failed downloading umm-t-json-schema.json"
      exit 1
    fi
    ummTWithSchemaUrl=$(jq --arg ummJsonSchemaUrl "$ummJsonSchemaUrl" '."$schema" = $ummJsonSchemaUrl' umm-t-json-schema-temp.json) || { echo "Failed setting \$schema on umm-t-json-schema.json"; exit 1; }
    echo "${ummTWithSchemaUrl}" > umm-t-json-schema.json
    #Create js file
    ummTFormatted=$(jq '.' umm-t-json-schema.json) || { echo "Failed formatting umm-t-json-schema.json"; exit 1; }
    echo "const ummTSchema = ${ummTFormatted}" > ummTSchema.js
    echo "$(echo "export default ummTSchema")" >> ummTSchema.js
    #Fail if any $ref points into a file we don't account for
    if grep -qE '"\$ref": *"[^#]' ummTSchema.js; then
      echo "ummTSchema.js has a \$ref into a file we don't merge:"
      grep -nE '"\$ref": *"[^#]' ummTSchema.js
      exit 1
    fi
}

cleanup() {
  \rm ./*-temp.*
  \rm ./*-schema.json
  \rm ./*Schema.js
}

{
  echo "Start downloading schema files"
  (ummC -ne 1) && (ummS -ne 1) && (ummV -ne 1) && (ummT -ne 1)
} || {
  echo "Failed downloading schema files"
  exit 1
}
echo "Successfully downloaded schema files"
echo "Copying schema files"
cp ./ummCSchema.js ./ummSSchema.js ./ummVarSchema.js ./ummTSchema.js ./static/src/js/schemas/umm/
if [ $? -ne 0 ]; then
  echo "Failed copying schema files"
  exit 1
fi
cleanup
echo "Done"
