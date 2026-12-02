/**
 * XXXX Scanner Configuration （Version 1.2.0）
 * 
 * Description: 
 * This is the configuration file for the XXXX Scanner.
 * 
 * Revision History:
 * -------------------------------------------------------------------
 * Date         Author          Version     Description
 * -------------------------------------------------------------------
 * 2025-11-28   Zeng Wei        v1.1.0      Add supplier label support
 * 2026-01-19   Zeng Wei        v1.1.1      Add duplicated label alert to support non-continuous scan
 * 2026-08-26   Zeng Wei        v1.1.2      Add Serial number parse for supplier label
 * 2026-09-04   Zeng Wei        v1.1.3      Remove NULL character from some special supplier label
 * 2026-10-13   Zeng Wei        v1.2.0      Support multi-line reuse via line code scanning
 * 
 * Last Modified: 2026-10-13 by Zeng Wei
 */

// -- label origin type flag (set to either SUPPLIER or INHOUSE)
var labelOriginType = "INHOUSE"
var previousScanStore = [""];

// ============================= Workstation Config =============================
// Line code QR format: LINE:<processFullName>:<scanIPAddress>
// Example:
//   LINE:4361-AP5-WP-CASE-MC:192.168.1.139
//   LINE:4362-AP5-WP-CASE-MC:192.168.1.140
//   LINE:4363-AP5-WP-CASE-MC:192.168.1.141
//
// The scanner must scan a Line Code QR first, then scan material labels.
// If no line code has been scanned, material labels will be rejected.

// Current line configuration (null = no line selected yet)
var currentLineProcessFullName = null;
var currentLineScanIPAddress = null;

// =========================== Supplier Config Related ==========================
var supplierTag = "SUPPLIER";
var supplierProcessFullName = "8888-Supplier-Supplier-Component";  // ####-AAA-aaaaaaaaa (Linecode-Line-Title), match Database
var supplierShift = "1";
var supplierOperator = "SU";


/** 
 * This method is invoked on a successful code read.
 * @param decodeResults - Array of results and scan information produced by the scanner.
 * @param readerProperties - Array of Scanner Properties.
 * @param output - Array allowing customization of the output behavior of the Scanner.
 **/
function onResult(decodeResults, readerProperties, output) {
    // if the result was not successfully decoded, escape immediately
    if (!decodeResults[0].decoded) {
        dmccCommand("OUTPUT.NOREAD");
        return;
    }

    // results decoded successfully; save the raw results
    var rawResults = decodeResults[0].content;
    var trimmedResult = rawResults.trim();

    // ============================= Line Code Handling =============================
    // Line code QR starts with "LINE:" and contains 3 colon-separated parts:
    //   LINE:<processFullName>:<scanIPAddress>
    if (trimmedResult.indexOf("LINE:") === 0) {
        var lineCodeParts = trimmedResult.split(":");
        if
        (
            lineCodeParts.length === 3
            && lineCodeParts[0] === "LINE"
            && lineCodeParts[1]
            && lineCodeParts[2]
        )
        {
            // valid line code; update current line configuration
            currentLineProcessFullName = lineCodeParts[1];
            currentLineScanIPAddress = lineCodeParts[2];
            output.OLED = "Line set: " + currentLineProcessFullName.split("-")[0];
            output.content = "";
        }
        else
        {
            // malformed line code
            dmccCommand("OUTPUT.DATAVALID-FAIL");
            output.OLED = "Invalid Line Code";
            output.content = "";
        }
        return;
    }

    // ============================= Line Selected Guard =============================
    // reject material labels if no line code has been scanned
    if (currentLineProcessFullName === null || currentLineScanIPAddress === null) {
        dmccCommand("OUTPUT.DATAVALID-FAIL");
        output.OLED = "Scan Line Code First!";
        output.content = "";
        return;
    }

    // ============================= Material Label Handling =============================
    // perform result pre-processing
    // check the code output against the previously scanned code(s)
    if (isStringInArray(previousScanStore, rawResults)) {
        // duplicate scan; throw an error
        output = duplicateScanError(output);
        return;
    }
    
    // not a duplicate scan; shift out the previous scan and add the new scan into the list
    // previousScanStore.shift();                 // comments this line of code to suport non-continuous scan
    previousScanStore.push(rawResults);

    // replace the newline between part number/name with a bar "|"
    rawResults = rawResults.replace(/\r?\n/g, "|");
    // replace unvisible characters
    rawResults = rawResults.replace(/\\0000[0-9a-fA-F]{2}/g, "");

    // split the string into an array by the bar symbol
    var inputList = rawResults.split("|");

    // judge the QR code belongs to inhouse or supplier
    // inhouse QR code length(8 - 9）
    // supplier QR code length(4 - 5)
    if (inputList.length == 4 || inputList.length == 5) {
        labelOriginType = "SUPPLIER";
    }
    else if (inputList.length == 8 || inputList.length == 9){
        labelOriginType = "INHOUSE"
    }
    else{
        dmccCommand("OUTPUT.NOREAD");
        return;
    }
    
    // remove whitespace, comma, ampersand, and newline characters from each field
    for (var i = 0; i < inputList.length; i++) { 
        _string = inputList[i]; 
        _string = _string.replace(/[\x00-\x1F]/g, "");
        // Clear \0000xx in some special lable
        _string = _string.replace(/\\0000[0-9a-fA-F]{2}/g, "");
        _string = _string.replace(/\s/g, "");
        _string = _string.replace(",", "");
        inputList[i] = _string; 
    }
    
    // create a month name -> number conversion dictionary
    var monthConversions = {
        "Jan": "01",
        "Feb": "02",
        "Mar": "03",
        "Apr": "04",
        "May": "05",
        "Jun": "06",
        "Jul": "07",
        "Aug": "08",
        "Sep": "09",
        "Oct": "10",
        "Nov": "11",
        "Dec": "12"
    }
    
    // get the raw scan date/time information from the Scanner
    var unformattedDate = String(readerProperties.trigger.creationDate).split(" ");
    
    // remove the weekday ([0]) and the timezone information ([5-end])
    unformattedDate = unformattedDate.slice(1, 5)
    
    // convert the month from name to number
    unformattedDate[0] = monthConversions[unformattedDate[0]]
    
    // format the month, day, and year into a date string of format MM/DD/YYYY
    var formattedDate = unformattedDate[0] + "/" + unformattedDate[1] + "/" + unformattedDate[2]
    
    // add the timestamp
    formattedDate += "-" + unformattedDate[3]
    
    // add the Scan date/time to the output
    var outputString = formattedDate;
    
    // add the IP address of the current line to the output
    outputString += "," + currentLineScanIPAddress;
    
    // Complete Supplier  Infor.
    if (labelOriginType == supplierTag) {

        // Process Full Name:
        outputString += "," + supplierProcessFullName.toString();

        // PartNumber:
        outputString += ","  + String(inputList[0]);

        // PartName:
        outputString += ","  + String(inputList[1]);

        // Quantity:
        outputString += ","  + String(inputList[3]);

        // LotNumber:SerialNumber
        outputString += ","  + String(inputList[2]) + ":" + String(inputList[4]);

        // DieNumber: (Filled by dummy space)
        outputString += ", " ;

        // LabelPrintDate: (Reuse scan date)
        outputString += "," + formattedDate;

        // Shift: (Filled by dummy "1")
        outputString += "," + supplierShift;

        // Operator: (Filled by "SUP")
        outputString += "," + supplierOperator;
    }
    else {
        // inhouse:add the processed Scan results to the output
        for (var i = 0; i < inputList.length; i++) {
            outputString += "," + String(inputList[i]);
        }
    }

    // add a newline character to the end of the output
    outputString += "\n"

    // send pre-processed output the output module and show a message on the screen
    output.content = currentLineProcessFullName + "," + outputString;

    // logic to parse out oled display on scanner
    var lineCodeDisplay = currentLineProcessFullName.split("-")[0];
    var oledParse = rawResults.split("|")
    var oledProcess = oledParse[0].split("-")
    if (labelOriginType == supplierTag) {
        output.OLED = "[" + lineCodeDisplay + "] " + labelOriginType + " JBK/Lot# " + oledParse[2] + " Valid Scan";
    }
    else
    {
        if (oledProcess.length == 5) {
            var oledDisplay = oledProcess[2] + "-" + oledProcess[3] + "-" + oledProcess[4] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = "[" + lineCodeDisplay + "] " + oledDisplay;
        }
        else if (oledProcess.length == 4) {
            var oledDisplay = oledProcess[2] + "-" + oledProcess[3] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = "[" + lineCodeDisplay + "] " + oledDisplay;
        }
        else {
            var oledDisplay = oledProcess[2] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = "[" + lineCodeDisplay + "] " + oledDisplay;
        }
    }
}

/**
 * Checks the passed Array for the passed String.
 * @param {string[]} array - The array to search in.
 * @param {String} string - The string to search `array` for.
 * @returns {boolean}
 */
function isStringInArray(array, string) {
	for (var i = 0; i < array.length; i++) {
		if (array[i] === string) {
			return true;
		}
	}
	return false;
}

/**
 * Throws a duplicate scan error to the Scanner. 
 * Sends a data validation failure command, sends a warning to the screen, and voids output.
 * @param {Array} output - The output module generated by the Scanner.
 * @returns {*} a modified `output` module.
 */
function duplicateScanError(output) {
    dmccCommand("OUTPUT.DATAVALID-FAIL");
    output.OLED = "Duplicated Label Scanned";
    output.content = "";
    return output;
}


// ============================= TEST EXPORTS =============================
// Annotate following code blocks when deploying to production environment
/*
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        onResult: onResult,
        labelOriginType: labelOriginType
    };
}
*/
// =========================== END TEST EXPORTS ===========================